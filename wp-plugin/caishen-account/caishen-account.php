<?php
/**
 * Plugin Name: Caishen Account
 * Description: Forgot-password and reset-password endpoints for caishenunited.com. The reset email links to the website (not wp-login.php). Only the website's server can call these endpoints (shared secret).
 * Version:     1.0.0
 * Author:      Caishen United
 *
 * Setup: add to wp-config.php (same value as CAISHEN_API_SECRET on the website host):
 *   define( 'CAISHEN_API_SECRET', 'long-random-string' );
 * Optional:
 *   define( 'CAISHEN_SITE_URL', 'https://www.caishenunited.com' );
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

        wp_mail($user->user_email, 'Reset your Caishen United password', $message);
        return $ok;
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
