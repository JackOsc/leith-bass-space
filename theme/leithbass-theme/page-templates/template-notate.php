<?php
/**
 * Template Name: NOTATE
 *
 * NOTATE, Jack's notation editor for bass (3.22.0). For whoever may open it (Leith Bass Content,
 * NOTATE), this page is the app itself, filling the screen: the Leith Bass Members plugin prints
 * NOTATE's own page and stops. Everyone else gets this page, saying what it is and, when it's for
 * members, how to get in.
 *
 * @package LeithBass
 */

if ( function_exists( 'lbs_notate_app' ) && leithbass_notate_open() ) {
	lbs_notate_app(); // prints NOTATE and exits
}

$leithbass_who = leithbass_notate_who();
get_header();
leithbass_page_head( 'notate' );
?>

<section class="section section-tool-intro">
	<div class="wrap">
		<div class="prose prose-lead reveal">
			<?php leithbass_text( 'notate_intro' ); ?>
		</div>
		<div class="notate-access reveal">
			<?php if ( 'members' === $leithbass_who && leithbass_portal_signin_url() && ! is_user_logged_in() ) : ?>
				<?php leithbass_text( 'notate_members_body' ); ?>
				<p><a class="btn" href="<?php echo esc_url( leithbass_portal_signin_url() ); ?>"><?php leithbass_text( 'notate_members_signin' ); ?></a></p>
			<?php elseif ( 'members' === $leithbass_who ) : ?>
				<?php leithbass_text( 'notate_members_body' ); ?>
			<?php else : ?>
				<?php leithbass_text( 'notate_me_body' ); ?>
			<?php endif; ?>
		</div>
	</div>
</section>

<section class="section section-ruled">
	<div class="wrap">
		<div class="grid-2">
			<div class="reveal">
				<span class="sub-label"><?php leithbass_text( 'notate_how_sub' ); ?></span>
				<h2><?php leithbass_text( 'notate_how_title' ); ?></h2>
			</div>
			<div class="prose reveal">
				<?php leithbass_text( 'notate_how_body' ); ?>
			</div>
		</div>
		<ul class="tool-list reveal">
			<?php foreach ( leithbass_points( 'notate_points' ) as $leithbass_point ) : ?>
				<li>
					<?php if ( $leithbass_point['label'] ) : ?><h3><?php echo wp_kses_post( $leithbass_point['label'] ); ?></h3><?php endif; ?>
					<p><?php echo wp_kses_post( ucfirst( $leithbass_point['text'] ) ); ?></p>
				</li>
			<?php endforeach; ?>
		</ul>
		<?php if ( 'me' === $leithbass_who && ! is_user_logged_in() ) : ?>
			<p class="notate-signin"><a href="<?php echo esc_url( wp_login_url( leithbass_page_url( 'notate' ) ) ); ?>">Sign in</a></p>
		<?php endif; ?>
	</div>
</section>

<?php leithbass_more_tools( 'notate' ); ?>

<?php get_footer(); ?>
