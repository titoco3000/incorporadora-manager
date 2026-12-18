import { cubicOut } from 'svelte/easing';
import { prefersReducedMotion } from 'svelte/motion';

// Options for Svelte transitions. Instant for people who turned animations off in their system
// (app.css does the same for the CSS ones).
export const motion = (duration = 200) => ({
	duration: prefersReducedMotion.current ? 0 : duration,
	easing: cubicOut
});
