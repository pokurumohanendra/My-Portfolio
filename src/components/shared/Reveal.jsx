import { motion } from "framer-motion";
import { fadeInUp, viewportOptions } from "../../animations/variants";

/** Reveal — fades its children in once as they scroll into view. */
export default function Reveal({ children, className = "", as = "div", delay = 0 }) {
  const Tag = motion[as];
  return (
    <Tag
      variants={fadeInUp}
      initial="hidden"
      whileInView="visible"
      viewport={viewportOptions}
      transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1], delay }}
      className={className}
    >
      {children}
    </Tag>
  );
}
