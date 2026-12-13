<?php
/**
 * Plugin Name: Caishen Account
 * Description: Forgot-password and reset-password endpoints for caishenunited.com. The reset email links to the website (not wp-login.php). Only the website's server can call these endpoints (shared secret).
 * Version:     1.1.0
 * Author:      Caishen United
 *
 * Setup: add to wp-config.php (same value as CAISHEN_API_SECRET on the website host):
 *   define( 'CAISHEN_API_SECRET', 'long-random-string' );
 * Optional:
 *   define( 'CAISHEN_SITE_URL', 'https://www.caishenunited.com' );
 *
 * Reset emails from the support mailbox (Hostinger). Without these, reset emails
 * go through the site's normal mail setup (e.g. WP Mail SMTP with order@):
 *   define( 'CAISHEN_SUPPORT_SMTP_USER', 'support@caishenunited.com' );
 *   define( 'CAISHEN_SUPPORT_SMTP_PASS', 'mailbox-password' );
 *   define( 'CAISHEN_SUPPORT_SMTP_HOST', 'smtp.hostinger.com' ); // default
 *   define( 'CAISHEN_SUPPORT_SMTP_PORT', 465 );                  // default, SSL
 */

if (!defined('ABSPATH')) {
    exit;
}

final class Caishen_Account
{
    const NS = 'caishen/v1';
    const THROTTLE_SECONDS = 120;

    public static function init()
    {
        add_action('rest_api_init', [__CLASS__, 'routes']);
    }

    private static function site_url()
    {
        return rtrim(defined('CAISHEN_SITE_URL') ? CAISHEN_SITE_URL : 'https://www.caishenunited.com', '/');
    }

    /** Only the website's server knows the secret. */
    public static function authorized(WP_REST_Request $req)
    {
        if (!defined('CAISHEN_API_SECRET') || strlen(CAISHEN_API_SECRET) < 32) {
            return new WP_Error('caishen_not_configured', 'Not configured', ['status' => 503]);
        }
        $given = (string) $req->get_header('x-caishen-secret');
        return hash_equals(CAISHEN_API_SECRET, $given)
            ? true
            : new WP_Error('caishen_forbidden', 'Forbidden', ['status' => 403]);
    }

    public static function routes()
    {
        register_rest_route(self::NS, '/password/forgot', [
            'methods'             => 'POST',
            'permission_callback' => [__CLASS__, 'authorized'],
            'callback'            => [__CLASS__, 'forgot'],
        ]);
        register_rest_route(self::NS, '/password/reset', [
            'methods'             => 'POST',
            'permission_callback' => [__CLASS__, 'authorized'],
            'callback'            => [__CLASS__, 'reset'],
        ]);
    }

    /**
     * Always answers the same way, so nobody can find out which emails have accounts.
     */
    public static function forgot(WP_REST_Request $req)
    {
        $ok    = new WP_REST_Response(['ok' => true]);
        $login = trim((string) $req->get_param('login'));
        if ($login === '' || strlen($login) > 120) {
            return $ok;
        }

        $user = is_email($login) ? get_user_by('email', $login) : get_user_by('login', $login);
        if (!$user) {
            return $ok;
        }

        // One email per account every couple of minutes.
        $throttle = 'cu_pw_reset_' . $user->ID;
        if (get_transient($throttle)) {
            return $ok;
        }
        set_transient($throttle, 1, self::THROTTLE_SECONDS);

        $key = get_password_reset_key($user);
        if (is_wp_error($key)) {
            return $ok;
        }

        $link = self::site_url() . '/reset-password?' . http_build_query([
            'key'   => $key,
            'login' => $user->user_login,
        ]);
        $name = $user->first_name ? $user->first_name : $user->display_name;

        $message  = "Hi {$name},\n\n";
        $message .= "We received a request to reset the password for your Caishen United account ({$user->user_login}).\n\n";
        $message .= "Set a new password here (link valid for 24 hours):\n{$link}\n\n";
        $message .= "If you didn't ask for this, you can ignore this email. Your password won't change.\n\n";
        $message .= "Caishen United";

        if (!self::send_support_mail($user->user_email, 'Reset your Caishen United password', $message)) {
            // Let the customer try again straight away, and leave a trace for the admin.
            delete_transient($throttle);
            error_log('[caishen-account] password reset email failed for user #' . $user->ID . ': ' . self::$last_mail_error);
        }
        return $ok;
    }

    private static $last_mail_error = '';

    /**
     * Sends through the support@ mailbox when its SMTP login is configured,
     * otherwise through whatever wp_mail is set up to use.
     */
    private static function send_support_mail($to, $subject, $message)
    {
        self::$last_mail_error = '';
        $on_fail = function ($error) {
            self::$last_mail_error = $error instanceof WP_Error ? $error->get_error_message() : 'unknown error';
        };
        add_action('wp_mail_failed', $on_fail);

        $use_support = defined('CAISHEN_SUPPORT_SMTP_USER') && defined('CAISHEN_SUPPORT_SMTP_PASS');
        $smtp = function ($mailer) {
            $mailer->isSMTP();
            $mailer->Host       = defined('CAISHEN_SUPPORT_SMTP_HOST') ? CAISHEN_SUPPORT_SMTP_HOST : 'smtp.hostinger.com';
            $mailer->Port       = defined('CAISHEN_SUPPORT_SMTP_PORT') ? (int) CAISHEN_SUPPORT_SMTP_PORT : 465;
            $mailer->SMTPSecure = $mailer->Port === 587 ? 'tls' : 'ssl';
            $mailer->SMTPAuth   = true;
            $mailer->Username   = CAISHEN_SUPPORT_SMTP_USER;
            $mailer->Password   = CAISHEN_SUPPORT_SMTP_PASS;
            // Hostinger only accepts mail "from" the mailbox that logged in.
            $mailer->setFrom(CAISHEN_SUPPORT_SMTP_USER, 'Caishen United Support', false);
            $mailer->Sender = CAISHEN_SUPPORT_SMTP_USER;
        };
        // Late priority so this wins over WP Mail SMTP's settings for this one email.
        if ($use_support) {
            add_action('phpmailer_init', $smtp, 999);
        }

        $sent = wp_mail($to, $subject, $message);

        if ($use_support) {
            remove_action('phpmailer_init', $smtp, 999);
        }
        remove_action('wp_mail_failed', $on_fail);
        return $sent;
    }

    public static function reset(WP_REST_Request $req)
    {
        $login    = (string) $req->get_param('login');
        $key      = (string) $req->get_param('key');
        $password = (string) $req->get_param('password');

        if (strlen($password) < 8 || strlen($password) > 200) {
            return new WP_REST_Response(['ok' => false, 'message' => 'Password must be at least 8 characters'], 400);
        }

        $user = check_password_reset_key($key, $login);
        if (is_wp_error($user)) {
            $expired = $user->get_error_code() === 'expired_key';
            return new WP_REST_Response([
                'ok'      => false,
                'message' => $expired
                    ? 'This reset link has expired. Please request a new one.'
                    : 'This reset link is invalid or already used. Please request a new one.',
            ], 400);
        }

        // Sets the new password and clears the reset key, so the link works only once.
        reset_password($user, $password);
        return new WP_REST_Response(['ok' => true]);
    }
}

Caishen_Account::init();
