<?php
/**
 * Plugin Name: Caishen Device Categories
 * Description: Manage the "Shop by Device" folders (e.g. Apple → iPhone 18 Series, Girlish Covers…) shown on caishenunited.com. Pick a parent category, add or edit its sub-folders, set their images, matching keywords and order.
 * Version:     1.0.0
 * Author:      Caishen United
 * Requires Plugins: woocommerce
 */

if (!defined('ABSPATH')) {
    exit;
}

final class Caishen_Device_Categories
{
    const TAX        = 'product_cat';
    const META_KEYS  = 'cu_keywords';
    const META_ORDER = 'cu_order';
    const PAGE       = 'caishen-device-categories';
    const CAP        = 'manage_product_terms';

    public static function init()
    {
        add_action('admin_menu', [__CLASS__, 'menu']);
        add_action('admin_enqueue_scripts', [__CLASS__, 'assets']);
        add_action('admin_post_cu_dc_save', [__CLASS__, 'handle_save']);
        add_action('admin_post_cu_dc_delete', [__CLASS__, 'handle_delete']);
        add_action('admin_post_cu_dc_seed', [__CLASS__, 'handle_seed']);

        // Extra fields on the normal WooCommerce category screens too
        add_action(self::TAX . '_add_form_fields', [__CLASS__, 'add_fields']);
        add_action(self::TAX . '_edit_form_fields', [__CLASS__, 'edit_fields']);
        add_action('created_' . self::TAX, [__CLASS__, 'save_term_fields']);
        add_action('edited_' . self::TAX, [__CLASS__, 'save_term_fields']);

        add_action('rest_api_init', [__CLASS__, 'rest']);
    }

    /* ------------------------------------------------------------------ */
    /* Data helpers                                                        */
    /* ------------------------------------------------------------------ */

    private static function image_url($term_id, $size = 'medium')
    {
        $thumb = (int) get_term_meta($term_id, 'thumbnail_id', true);
        if (!$thumb) {
            return '';
        }
        $url = wp_get_attachment_image_url($thumb, $size);
        return $url ? $url : '';
    }

    private static function keywords($term_id)
    {
        $raw = (string) get_term_meta($term_id, self::META_KEYS, true);
        $list = array_filter(array_map('trim', explode(',', strtolower($raw))));
        return array_values($list);
    }

    private static function children($parent_id)
    {
        $terms = get_terms([
            'taxonomy'   => self::TAX,
            'parent'     => (int) $parent_id,
            'hide_empty' => false,
        ]);
        if (is_wp_error($terms)) {
            return [];
        }
        usort($terms, function ($a, $b) {
            $oa = (int) get_term_meta($a->term_id, self::META_ORDER, true);
            $ob = (int) get_term_meta($b->term_id, self::META_ORDER, true);
            return $oa === $ob ? strcasecmp($a->name, $b->name) : $oa - $ob;
        });
        return $terms;
    }

    private static function top_level()
    {
        $terms = get_terms([
            'taxonomy'   => self::TAX,
            'parent'     => 0,
            'hide_empty' => false,
            'orderby'    => 'name',
        ]);
        return is_wp_error($terms) ? [] : $terms;
    }

    private static function page_url($args = [])
    {
        return add_query_arg(array_merge(['post_type' => 'product', 'page' => self::PAGE], $args), admin_url('edit.php'));
    }

    /* ------------------------------------------------------------------ */
    /* REST API: /wp-json/caishen/v1/device-categories/apple               */
    /* ------------------------------------------------------------------ */

    public static function rest()
    {
        register_rest_route('caishen/v1', '/device-categories/(?P<slug>[a-z0-9-]+)', [
            'methods'             => 'GET',
            'permission_callback' => '__return_true',
            'callback'            => function (WP_REST_Request $req) {
                $parent = get_term_by('slug', sanitize_title($req['slug']), self::TAX);
                if (!$parent) {
                    return new WP_REST_Response(['parent' => null, 'children' => []], 404);
                }
                $children = array_map(function ($t) {
                    return [
                        'id'       => $t->term_id,
                        'name'     => html_entity_decode($t->name),
                        'slug'     => $t->slug,
                        'image'    => self::image_url($t->term_id),
                        'keywords' => self::keywords($t->term_id),
                        'order'    => (int) get_term_meta($t->term_id, self::META_ORDER, true),
                        'count'    => (int) $t->count,
                    ];
                }, self::children($parent->term_id));

                $res = new WP_REST_Response([
                    'parent'   => [
                        'id'    => $parent->term_id,
                        'name'  => html_entity_decode($parent->name),
                        'slug'  => $parent->slug,
                        'image' => self::image_url($parent->term_id),
                    ],
                    'children' => $children,
                ]);
                $res->header('Cache-Control', 'public, max-age=60');
                return $res;
            },
        ]);
    }

    /* ------------------------------------------------------------------ */
    /* Fields on WooCommerce's own category add/edit screens              */
    /* ------------------------------------------------------------------ */

    public static function add_fields()
    {
        wp_nonce_field('cu_dc_term', 'cu_dc_term_nonce'); ?>
        <div class="form-field">
            <label for="cu_keywords"><?php esc_html_e('Match keywords (Shop by Device)'); ?></label>
            <input type="text" name="cu_keywords" id="cu_keywords" value="" placeholder="iphone 18, 18 pro" />
            <p class="description">Comma separated. Products whose name contains any of these words show in this folder, along with products assigned to this category.</p>
        </div>
        <div class="form-field">
            <label for="cu_order"><?php esc_html_e('Folder order'); ?></label>
            <input type="number" name="cu_order" id="cu_order" value="0" />
            <p class="description">Lower numbers appear first.</p>
        </div>
        <?php
    }

    public static function edit_fields($term)
    {
        wp_nonce_field('cu_dc_term', 'cu_dc_term_nonce'); ?>
        <tr class="form-field">
            <th scope="row"><label for="cu_keywords">Match keywords (Shop by Device)</label></th>
            <td>
                <input type="text" name="cu_keywords" id="cu_keywords" value="<?php echo esc_attr(get_term_meta($term->term_id, self::META_KEYS, true)); ?>" />
                <p class="description">Comma separated. Products whose name contains any of these words show in this folder, along with products assigned to this category.</p>
            </td>
        </tr>
        <tr class="form-field">
            <th scope="row"><label for="cu_order">Folder order</label></th>
            <td>
                <input type="number" name="cu_order" id="cu_order" value="<?php echo esc_attr((int) get_term_meta($term->term_id, self::META_ORDER, true)); ?>" />
                <p class="description">Lower numbers appear first.</p>
            </td>
        </tr>
        <?php
    }

    public static function save_term_fields($term_id)
    {
        if (!isset($_POST['cu_dc_term_nonce']) || !wp_verify_nonce(sanitize_text_field(wp_unslash($_POST['cu_dc_term_nonce'])), 'cu_dc_term')) {
            return;
        }
        if (!current_user_can(self::CAP)) {
            return;
        }
        if (isset($_POST['cu_keywords'])) {
            update_term_meta($term_id, self::META_KEYS, sanitize_text_field(wp_unslash($_POST['cu_keywords'])));
        }
        if (isset($_POST['cu_order'])) {
            update_term_meta($term_id, self::META_ORDER, (int) $_POST['cu_order']);
        }
    }

    /* ------------------------------------------------------------------ */
    /* Admin page: Products → Shop by Device                              */
    /* ------------------------------------------------------------------ */

    public static function menu()
    {
        add_submenu_page(
            'edit.php?post_type=product',
            'Shop by Device',
            'Shop by Device',
            self::CAP,
            self::PAGE,
            [__CLASS__, 'render']
        );
    }

    public static function assets($hook)
    {
        if (strpos((string) $hook, self::PAGE) === false) {
            return;
        }
        wp_enqueue_media();
        wp_add_inline_script('jquery-core', self::media_js());
        wp_add_inline_style('wp-admin', self::css());
    }

    private static function media_js()
    {
        return <<<JS
jQuery(function ($) {
  $(document).on('click', '.cu-pick-image', function (e) {
    e.preventDefault();
    var box = $(this).closest('.cu-image-field');
    var frame = wp.media({ title: 'Choose folder image', button: { text: 'Use this image' }, multiple: false, library: { type: 'image' } });
    frame.on('select', function () {
      var a = frame.state().get('selection').first().toJSON();
      box.find('input.cu-image-id').val(a.id);
      var url = (a.sizes && a.sizes.thumbnail) ? a.sizes.thumbnail.url : a.url;
      box.find('.cu-image-preview').html('<img src="' + url + '" />');
      box.find('.cu-remove-image').show();
    });
    frame.open();
  });
  $(document).on('click', '.cu-remove-image', function (e) {
    e.preventDefault();
    var box = $(this).closest('.cu-image-field');
    box.find('input.cu-image-id').val('');
    box.find('.cu-image-preview').html('<span class="cu-noimg">No image</span>');
    $(this).hide();
  });
  $('#cu-parent-select').on('change', function () { this.form.submit(); });
});
JS;
    }

    private static function css()
    {
        return '
.cu-dc-wrap .cu-card{background:#fff;border:1px solid #dcdcde;border-radius:8px;padding:20px;margin:16px 0;max-width:1100px}
.cu-dc-wrap table.cu-table td{vertical-align:middle}
.cu-dc-wrap .cu-thumb,.cu-dc-wrap .cu-image-preview img{width:56px;height:56px;object-fit:cover;border-radius:10px;border:1px solid #e0e0e0;background:#f6f7f7}
.cu-dc-wrap .cu-noimg{display:inline-flex;width:56px;height:56px;align-items:center;justify-content:center;border-radius:10px;border:1px dashed #c3c4c7;color:#8c8f94;font-size:11px}
.cu-dc-wrap .cu-image-field{display:flex;align-items:center;gap:10px}
.cu-dc-wrap .cu-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:14px;align-items:end}
.cu-dc-wrap .cu-grid label{display:block;font-weight:600;margin-bottom:4px}
.cu-dc-wrap .cu-grid input[type=text],.cu-dc-wrap .cu-grid input[type=number]{width:100%}
.cu-dc-wrap .cu-kw{color:#50575e;font-size:12px}
.cu-dc-wrap details summary{cursor:pointer;color:#2271b1}
';
    }

    private static function image_field($name, $thumb_id)
    {
        $url = $thumb_id ? wp_get_attachment_image_url($thumb_id, 'thumbnail') : '';
        ?>
        <div class="cu-image-field">
            <span class="cu-image-preview"><?php echo $url ? '<img src="' . esc_url($url) . '" />' : '<span class="cu-noimg">No image</span>'; ?></span>
            <input type="hidden" class="cu-image-id" name="<?php echo esc_attr($name); ?>" value="<?php echo esc_attr($thumb_id ?: ''); ?>" />
            <button class="button cu-pick-image">Choose image</button>
            <a href="#" class="cu-remove-image" <?php echo $url ? '' : 'style="display:none"'; ?>>Remove</a>
        </div>
        <?php
    }

    public static function render()
    {
        if (!current_user_can(self::CAP)) {
            wp_die('Not allowed');
        }

        $parents = self::top_level();
        $apple   = get_term_by('slug', 'apple', self::TAX);
        $sel_id  = isset($_GET['parent']) ? (int) $_GET['parent'] : ($apple ? $apple->term_id : (isset($parents[0]) ? $parents[0]->term_id : 0));
        $sel     = $sel_id ? get_term($sel_id, self::TAX) : null;
        $edit_id = isset($_GET['edit']) ? (int) $_GET['edit'] : 0;
        $notice  = isset($_GET['cu_msg']) ? sanitize_text_field(wp_unslash($_GET['cu_msg'])) : '';
        ?>
        <div class="wrap cu-dc-wrap">
            <h1>Shop by Device</h1>
            <p>These folders appear on the website when a customer opens a brand (for example <strong>Apple</strong> on the homepage). Choose the parent brand, then add, edit, reorder or remove its folders and their images.</p>

            <?php if ($notice) : ?>
                <div class="notice notice-success is-dismissible"><p><?php echo esc_html($notice); ?></p></div>
            <?php endif; ?>

            <?php if (!$apple) : ?>
                <div class="cu-card">
                    <h2>Quick start</h2>
                    <p>There is no <code>apple</code> parent category yet. Create it with the default folders (iPhone 18, Girlish Covers, iPhone 17, 16, 15, 14, Classic iPhones)? You can edit everything afterwards.</p>
                    <form method="post" action="<?php echo esc_url(admin_url('admin-post.php')); ?>">
                        <?php wp_nonce_field('cu_dc_seed'); ?>
                        <input type="hidden" name="action" value="cu_dc_seed" />
                        <button class="button button-primary">Create Apple folders</button>
                    </form>
                </div>
            <?php endif; ?>

            <form method="get" class="cu-card">
                <input type="hidden" name="post_type" value="product" />
                <input type="hidden" name="page" value="<?php echo esc_attr(self::PAGE); ?>" />
                <label for="cu-parent-select"><strong>Parent category:</strong></label>
                <select id="cu-parent-select" name="parent">
                    <?php foreach ($parents as $p) : ?>
                        <option value="<?php echo esc_attr($p->term_id); ?>" <?php selected($p->term_id, $sel_id); ?>><?php echo esc_html($p->name); ?> (<?php echo esc_html($p->slug); ?>)</option>
                    <?php endforeach; ?>
                </select>
                <noscript><button class="button">Show</button></noscript>
                <?php if ($sel && !is_wp_error($sel)) : ?>
                    <p class="description">Website data feed: <code><?php echo esc_html(rest_url('caishen/v1/device-categories/' . $sel->slug)); ?></code></p>
                <?php endif; ?>
            </form>

            <?php if ($sel && !is_wp_error($sel)) :
                $children = self::children($sel->term_id); ?>
                <div class="cu-card">
                    <h2>Folders under “<?php echo esc_html($sel->name); ?>”</h2>
                    <table class="widefat striped cu-table">
                        <thead><tr><th style="width:70px">Image</th><th>Folder</th><th>Match keywords</th><th style="width:70px">Order</th><th style="width:80px">Products</th><th style="width:170px">Actions</th></tr></thead>
                        <tbody>
                        <?php if (!$children) : ?>
                            <tr><td colspan="6">No folders yet, add one below.</td></tr>
                        <?php endif; ?>
                        <?php foreach ($children as $c) :
                            $img = self::image_url($c->term_id, 'thumbnail'); ?>
                            <tr>
                                <td><?php echo $img ? '<img class="cu-thumb" src="' . esc_url($img) . '" />' : '<span class="cu-noimg">Auto</span>'; ?></td>
                                <td><strong><?php echo esc_html($c->name); ?></strong><br /><span class="cu-kw"><?php echo esc_html($c->slug); ?></span></td>
                                <td class="cu-kw"><?php echo esc_html(implode(', ', self::keywords($c->term_id)) ?: '—'); ?></td>
                                <td><?php echo esc_html((int) get_term_meta($c->term_id, self::META_ORDER, true)); ?></td>
                                <td><?php echo esc_html($c->count); ?></td>
                                <td>
                                    <a class="button button-small" href="<?php echo esc_url(self::page_url(['parent' => $sel->term_id, 'edit' => $c->term_id])); ?>#cu-form">Edit</a>
                                    <form method="post" action="<?php echo esc_url(admin_url('admin-post.php')); ?>" style="display:inline" onsubmit="return confirm('Delete this folder? Products inside it are NOT deleted.');">
                                        <?php wp_nonce_field('cu_dc_delete_' . $c->term_id); ?>
                                        <input type="hidden" name="action" value="cu_dc_delete" />
                                        <input type="hidden" name="term_id" value="<?php echo esc_attr($c->term_id); ?>" />
                                        <input type="hidden" name="parent" value="<?php echo esc_attr($sel->term_id); ?>" />
                                        <button class="button button-small button-link-delete">Delete</button>
                                    </form>
                                </td>
                            </tr>
                        <?php endforeach; ?>
                        </tbody>
                    </table>
                    <p class="description">“Auto” image = the first product in that folder is used. Products show in a folder if they are assigned to that category <em>or</em> their name contains one of its keywords.</p>
                </div>

                <?php
                $editing = $edit_id ? get_term($edit_id, self::TAX) : null;
                if ($editing && is_wp_error($editing)) {
                    $editing = null;
                }
                ?>
                <div class="cu-card" id="cu-form">
                    <h2><?php echo $editing ? 'Edit folder: ' . esc_html($editing->name) : 'Add a folder'; ?></h2>
                    <form method="post" action="<?php echo esc_url(admin_url('admin-post.php')); ?>">
                        <?php wp_nonce_field('cu_dc_save'); ?>
                        <input type="hidden" name="action" value="cu_dc_save" />
                        <input type="hidden" name="term_id" value="<?php echo esc_attr($editing ? $editing->term_id : 0); ?>" />
                        <div class="cu-grid">
                            <div>
                                <label for="cu_name">Folder name</label>
                                <input type="text" id="cu_name" name="name" required value="<?php echo esc_attr($editing ? $editing->name : ''); ?>" placeholder="iPhone 18 Series" />
                            </div>
                            <div>
                                <label for="cu_parent">Parent</label>
                                <select id="cu_parent" name="parent">
                                    <?php foreach ($parents as $p) : ?>
                                        <option value="<?php echo esc_attr($p->term_id); ?>" <?php selected($p->term_id, $editing ? $editing->parent : $sel->term_id); ?>><?php echo esc_html($p->name); ?></option>
                                    <?php endforeach; ?>
                                </select>
                            </div>
                            <div>
                                <label for="cu_kw">Match keywords</label>
                                <input type="text" id="cu_kw" name="keywords" value="<?php echo esc_attr($editing ? get_term_meta($editing->term_id, self::META_KEYS, true) : ''); ?>" placeholder="iphone 18, 18 pro" />
                            </div>
                            <div>
                                <label for="cu_ord">Order</label>
                                <input type="number" id="cu_ord" name="order" value="<?php echo esc_attr($editing ? (int) get_term_meta($editing->term_id, self::META_ORDER, true) : (count($children) + 1) * 10); ?>" />
                            </div>
                        </div>
                        <p><label><strong>Folder image</strong></label></p>
                        <?php self::image_field('image_id', $editing ? (int) get_term_meta($editing->term_id, 'thumbnail_id', true) : 0); ?>
                        <p>
                            <button class="button button-primary"><?php echo $editing ? 'Save changes' : 'Add folder'; ?></button>
                            <?php if ($editing) : ?>
                                <a class="button" href="<?php echo esc_url(self::page_url(['parent' => $sel->term_id])); ?>">Cancel</a>
                            <?php endif; ?>
                        </p>
                    </form>
                </div>
            <?php endif; ?>
        </div>
        <?php
    }

    /* ------------------------------------------------------------------ */
    /* Form handlers                                                       */
    /* ------------------------------------------------------------------ */

    private static function guard($nonce_action)
    {
        if (!current_user_can(self::CAP)) {
            wp_die('Not allowed');
        }
        check_admin_referer($nonce_action);
    }

    private static function back($parent, $msg)
    {
        wp_safe_redirect(self::page_url(['parent' => (int) $parent, 'cu_msg' => $msg]));
        exit;
    }

    public static function handle_save()
    {
        self::guard('cu_dc_save');
        $term_id  = isset($_POST['term_id']) ? (int) $_POST['term_id'] : 0;
        $name     = isset($_POST['name']) ? sanitize_text_field(wp_unslash($_POST['name'])) : '';
        $parent   = isset($_POST['parent']) ? (int) $_POST['parent'] : 0;
        $keywords = isset($_POST['keywords']) ? sanitize_text_field(wp_unslash($_POST['keywords'])) : '';
        $order    = isset($_POST['order']) ? (int) $_POST['order'] : 0;
        $image_id = isset($_POST['image_id']) ? (int) $_POST['image_id'] : 0;

        if ($name === '') {
            self::back($parent, 'Folder name is required.');
        }

        if ($term_id) {
            $res = wp_update_term($term_id, self::TAX, ['name' => $name, 'parent' => $parent]);
        } else {
            $res = wp_insert_term($name, self::TAX, ['parent' => $parent]);
        }
        if (is_wp_error($res)) {
            self::back($parent, 'Error: ' . $res->get_error_message());
        }
        $id = (int) $res['term_id'];
        update_term_meta($id, self::META_KEYS, $keywords);
        update_term_meta($id, self::META_ORDER, $order);
        if ($image_id) {
            update_term_meta($id, 'thumbnail_id', $image_id);
        } else {
            delete_term_meta($id, 'thumbnail_id');
        }
        self::back($parent, $term_id ? 'Folder updated.' : 'Folder added.');
    }

    public static function handle_delete()
    {
        $term_id = isset($_POST['term_id']) ? (int) $_POST['term_id'] : 0;
        self::guard('cu_dc_delete_' . $term_id);
        $parent = isset($_POST['parent']) ? (int) $_POST['parent'] : 0;
        if ($term_id) {
            wp_delete_term($term_id, self::TAX);
        }
        self::back($parent, 'Folder deleted.');
    }

    public static function handle_seed()
    {
        self::guard('cu_dc_seed');
        $apple = get_term_by('slug', 'apple', self::TAX);
        if (!$apple) {
            $res = wp_insert_term('Apple', self::TAX, ['slug' => 'apple']);
            if (is_wp_error($res)) {
                self::back(0, 'Error: ' . $res->get_error_message());
            }
            $apple_id = (int) $res['term_id'];
        } else {
            $apple_id = $apple->term_id;
        }

        $defaults = [
            ['iPhone 18 Series', 'iphone-18-series', 'iphone 18'],
            ['Girlish Covers', 'girlish-covers', 'girlish'],
            ['iPhone 17 Series', 'iphone-17-series', 'iphone 17'],
            ['iPhone 16 Series', 'iphone-16-series', 'iphone 16'],
            ['iPhone 15 Series', 'iphone-15-series', 'iphone 15'],
            ['iPhone 14 Series', 'iphone-14-series', 'iphone 14'],
            ['Classic iPhones', 'classic-iphones', 'iphone 13, iphone 12, iphone 11, iphone x, iphone se'],
        ];
        foreach ($defaults as $i => $d) {
            if (get_term_by('slug', $d[1], self::TAX)) {
                continue;
            }
            $res = wp_insert_term($d[0], self::TAX, ['slug' => $d[1], 'parent' => $apple_id]);
            if (!is_wp_error($res)) {
                update_term_meta((int) $res['term_id'], self::META_KEYS, $d[2]);
                update_term_meta((int) $res['term_id'], self::META_ORDER, ($i + 1) * 10);
            }
        }
        self::back($apple_id, 'Apple folders created.');
    }
}

Caishen_Device_Categories::init();
