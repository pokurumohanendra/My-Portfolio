// Restrained motion: short fades with a small upward drift.
// Reduced-motion is honoured globally via <MotionConfig reducedMotion="user">.

export const fadeInUp = {
  hidden: { opacity: 0, y: 20 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.5, ease: [0.22, 1, 0.36, 1] },
  },
};

export const staggerContainer = {
  hidden: {},
  visible: { transition: { staggerChildren: 0.06 } },
};

export const viewportOptions = { once: true, margin: "-60px" };

export const expandPanel = {
  hidden: { height: 0, opacity: 0 },
  visible: {
    height: "auto",
    opacity: 1,
    transition: { height: { duration: 0.3 }, opacity: { duration: 0.2, delay: 0.08 } },
  },
  exit: {
    height: 0,
    opacity: 0,
    transition: { height: { duration: 0.25 }, opacity: { duration: 0.12 } },
  },
};
