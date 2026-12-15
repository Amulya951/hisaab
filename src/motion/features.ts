// Loaded after first paint by MotionRoot (LazyMotion), so motion's animation
// engine isn't part of the initial download. domMax adds layout animations
// (the add-expense morph) and drag (swipe to delete) to the basics.
import { domMax } from 'motion/react';

export default domMax;
