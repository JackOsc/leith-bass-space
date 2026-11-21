<?php
/**
 * NOTATE (1.15.0): Jack's notation editor for bass, at /notate/.
 *
 * NOTATE is built in its own repository (JackOsc/LBS_Notate) as plain files; tools/copy-notate.py
 * copies it into assets/notate/. It is a whole app that fills the screen, so its page is NOTATE's
 * own index.html, not a theme page: the theme's NOTATE page (template-notate.php) hands over to
 * lbs_notate_app() for whoever may use it, and shows what NOTATE is to everyone else.
 *
 * Who may use it is the theme's choice (Leith Bass Content, NOTATE): just Jack (an administrator),
 * members as well, or everyone. An administrator always may.
 *
 *   /notate/                       the app (the theme's page)
 *   /notate/sw.js                  its service worker, so it works offline once opened
 *   /notate/manifest.webmanifest   so it can be added to the home screen as an app of its own
 *
 * Its scripts, styles and icons are served from the plugin's folder as they are.
 *
 * @package LeithBassMembers
 */

if ( ! defined( 'ABSPATH' ) ) { exit; }

/** Where NOTATE's page is. The theme says, if it has moved; /notate/ otherwise. */
function lbs_notate_url( $file = '' ) {
	$url = (string) apply_filters( 'lbs_notate_url', home_url( '/notate/' ) );
	return trailingslashit( $url ) . $file;
}

/** The plugin's copy of NOTATE, for files served as they are. */
function lbs_notate_assets_url() {
	return LBS_URL . 'assets/notate/';
}

/** The version of NOTATE that was copied in (from its app.js). */
function lbs_notate_version() {
	static $v = null;
	if ( null === $v ) {
		$v   = '';
		$app = LBS_DIR . 'assets/notate/app/js/app.js';
		if ( is_readable( $app ) && preg_match( "/var VERSION = '([0-9.]+)'/", (string) file_get_contents( $app ), $m ) ) { // phpcs:ignore
			$v = $m[1];
		}
	}
	return $v;
}

/** True when the copy is there to serve. */
function lbs_notate_installed() {
	return is_readable( LBS_DIR . 'assets/notate/index.html' );
}

/**
 * Who may use it: 'me' (administrators), 'members' (and members with access) or 'everyone'.
 * The theme sets it; without the theme it is just Jack.
 */
function lbs_notate_who() {
	$who = (string) apply_filters( 'lbs_notate_who', 'me' );
	return in_array( $who, array( 'me', 'members', 'everyone' ), true ) ? $who : 'me';
}

/** May whoever is looking use NOTATE? */
function lbs_notate_may_use() {
	if ( ! lbs_notate_installed() ) { return false; }
	if ( current_user_can( 'manage_options' ) ) { return true; }
	$who = lbs_notate_who();
	if ( 'everyone' === $who ) { return true; }
	if ( 'members' === $who && is_user_logged_in() ) {
		$me = get_current_user_id();
		return lbs_is_member( $me ) && lbs_can_access( $me );
	}
	return false;
}

/** A query string that changes with each release, so a new copy is fetched. */
function lbs_notate_ver() {
	return 'v=' . rawurlencode( lbs_notate_version() . '-' . LBS_VERSION );
}

/** NOTATE's own files, as its service worker lists them, mapped to where they are served from. */
function lbs_notate_shell() {
	$js = is_readable( LBS_DIR . 'assets/notate/sw.js' ) ? (string) file_get_contents( LBS_DIR . 'assets/notate/sw.js' ) : ''; // phpcs:ignore
	$files = array();
	if ( preg_match( '/var FILES = (\[[^\]]*\]);/s', $js, $m ) ) {
		$files = json_decode( str_replace( "'", '"', $m[1] ), true );
	}
	$out = array( lbs_notate_url() );
	foreach ( (array) $files as $f ) {
		if ( './' === $f || 'index.html' === $f ) { continue; }
		if ( 'manifest.webmanifest' === $f ) { $out[] = lbs_notate_url( 'manifest.webmanifest' ); continue; }
		$out[] = lbs_notate_assets_url() . $f . '?' . lbs_notate_ver();
	}
	return array_values( array_unique( $out ) );
}

/**
 * The app itself: NOTATE's index.html with its files pointed at the plugin's copy, and a word to
 * the app that it is on leithbass.space (its name in the top bar goes back to the site).
 * Prints the whole page and stops.
 */
function lbs_notate_app() {
	$html = (string) file_get_contents( LBS_DIR . 'assets/notate/index.html' ); // phpcs:ignore
	$base = lbs_notate_assets_url();
	$ver  = lbs_notate_ver();
	// src="app/…" and href="app/…" (scripts, styles, icons): the plugin's copy, with the release on the end
	$html = preg_replace_callback( '/(\s(?:src|href))="app\/([^"?#]+)"/', function ( $m ) use ( $base, $ver ) {
		return $m[1] . '="' . esc_url( $base . 'app/' . $m[2] . '?' . $ver ) . '"';
	}, $html );
	$host = array(
		'home'    => home_url( '/' ),
		'name'    => 'leithbass.space',
		'tools'   => home_url( '/tools/' ),
		'version' => LBS_VERSION,
	);
	$head = '<meta name="robots" content="noindex">' . "\n"
		. '<script>window.NOTATE_HOST = ' . wp_json_encode( $host, JSON_UNESCAPED_SLASHES ) . ';</script>' . "\n";
	$html = preg_replace( '/<\/title>/', '</title>' . "\n" . $head, $html, 1 );

	nocache_headers();
	header( 'Content-Type: text/html; charset=utf-8' );
	header( 'X-Robots-Tag: noindex' );
	echo $html; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- NOTATE's own page, its file URLs escaped above.
	exit;
}

/** /notate/manifest.webmanifest: NOTATE's, with its icons where the plugin keeps them. */
function lbs_notate_serve_manifest() {
	$m = json_decode( (string) file_get_contents( LBS_DIR . 'assets/notate/manifest.webmanifest' ), true ); // phpcs:ignore
	$m = is_array( $m ) ? $m : array();
	$scope = wp_parse_url( lbs_notate_url(), PHP_URL_PATH );
	$m['id']        = $scope;
	$m['start_url'] = $scope;
	$m['scope']     = $scope;
	foreach ( isset( $m['icons'] ) ? $m['icons'] : array() as $k => $icon ) {
		$m['icons'][ $k ]['src'] = lbs_notate_assets_url() . $icon['src'];
	}
	header( 'Content-Type: application/manifest+json; charset=utf-8' );
	header( 'Cache-Control: public, max-age=86400' );
	echo wp_json_encode( $m, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT ); // phpcs:ignore
	exit;
}

/** /notate/sw.js: NOTATE's service worker, with its list of files where they are served from. */
function lbs_notate_serve_sw() {
	$js = (string) file_get_contents( LBS_DIR . 'assets/notate/sw.js' ); // phpcs:ignore
	$js = preg_replace( '/var FILES = \[[^\]]*\];/s', 'var FILES = ' . wp_json_encode( lbs_notate_shell(), JSON_UNESCAPED_SLASHES ) . ';', $js, 1 );
	// One cache a release of the site, so a new copy of NOTATE (or of the site's page) comes with it.
	$js = preg_replace( "/var CACHE = '[^']*';/", "var CACHE = 'lbs-notate-" . esc_js( lbs_notate_version() . '-' . LBS_VERSION ) . "';", $js, 1 );
	header( 'Content-Type: application/javascript; charset=utf-8' );
	header( 'Cache-Control: no-cache' );
	header( 'Service-Worker-Allowed: ' . wp_parse_url( lbs_notate_url(), PHP_URL_PATH ) );
	echo $js; // phpcs:ignore
	exit;
}

/* The two files, at addresses inside /notate/ so the service worker's reach is NOTATE's page. */
add_action( 'init', function () {
	add_rewrite_rule( '^notate/manifest\.webmanifest$', 'index.php?lbs_notate=manifest', 'top' );
	add_rewrite_rule( '^notate/sw\.js$', 'index.php?lbs_notate=sw', 'top' );
}, 19 ); // before core.php's flush on a new version (priority 20)

add_filter( 'query_vars', function ( $vars ) {
	$vars[] = 'lbs_notate';
	return $vars;
} );

add_action( 'template_redirect', function () {
	$what = (string) get_query_var( 'lbs_notate' );
	if ( '' === $what || ! lbs_notate_installed() ) { return; }
	if ( 'manifest' === $what ) { lbs_notate_serve_manifest(); }
	if ( 'sw' === $what ) { lbs_notate_serve_sw(); }
}, 0 );

add_filter( 'redirect_canonical', function ( $redirect ) {
	return get_query_var( 'lbs_notate' ) ? false : $redirect;
} );
