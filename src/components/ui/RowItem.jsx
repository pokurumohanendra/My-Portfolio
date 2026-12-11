import Reveal from "../shared/Reveal";

/** RowItem — a dated row: meta on the left, content on the right. */
export default function RowItem({ meta, as, children, index = 0 }) {
  return (
    <Reveal as={as} className="row-item" delay={index * 0.06}>
      <div>{meta}</div>
      <div>{children}</div>
    </Reveal>
  );
}
