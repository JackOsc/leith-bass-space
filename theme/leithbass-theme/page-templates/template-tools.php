<?php
/**
 * Template Name: Tools
 *
 * Every tool in one place (3.22.0), the first page under Tools in the menu: the Shed, the free
 * metronome, drone and tuner, the three trainers, and NOTATE for whoever it's shown to. Each card
 * says at its foot whether it's free, with sessions, or not open yet.
 *
 * @package LeithBass
 */

get_header();
leithbass_page_head( 'tools' );
$leithbass_tools = leithbass_tools_list();
?>

<section class="section section-tool-intro">
	<div class="wrap">
		<div class="prose prose-lead reveal">
			<?php leithbass_text( 'tools_intro' ); ?>
		</div>
		<ul class="tool-links tool-links-all reveal">
			<?php foreach ( $leithbass_tools as $leithbass_slug => $leithbass_tool ) : ?>
				<li<?php echo 'shed' === $leithbass_slug ? ' class="is-shed"' : ''; ?>><a href="<?php echo esc_url( leithbass_page_url( $leithbass_slug ) ); ?>">
					<h3><?php echo esc_html( $leithbass_tool[0] ); ?></h3>
					<p><?php leithbass_text( $leithbass_tool[1] ); ?></p>
					<span class="tool-links-go"><?php echo esc_html( wp_strip_all_tags( $leithbass_tool[2] ) ); ?></span>
				</a></li>
			<?php endforeach; ?>
		</ul>
	</div>
</section>

<section class="cta">
	<div class="wrap reveal">
		<h2><?php leithbass_text( 'shed_cta_heading' ); ?></h2>
		<?php leithbass_text( 'shed_cta_body' ); ?>
		<a class="btn" href="<?php echo esc_url( home_url( '/contact/' ) ); ?>"><?php leithbass_text( 'shed_cta_label' ); ?></a>
	</div>
</section>

<?php get_footer(); ?>
