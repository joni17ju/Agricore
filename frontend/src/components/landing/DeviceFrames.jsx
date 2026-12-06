/**
 * The laptop, tablet and phone frames of the home page hero. The screens keep
 * the proportions of the old screenshots (1400 × 766, 700 × 918, 480 × 1029),
 * so the hero has the same size before and after the animated scenes load.
 * With no children the screens are plain dark glass (the loading state).
 */
export default function DeviceFrames({ laptop = null, tablet = null, phone = null, className = '', ...props }) {
  return (
    <div className={`device-stack ${className}`} aria-hidden="true" {...props}>
      <div className="device device--laptop">
        <div className="device__screen">{laptop}</div>
        <span className="device__base" />
      </div>
      <div className="device device--tablet">
        <div className="device__screen">{tablet}</div>
      </div>
      <div className="device device--phone">
        <div className="device__screen">{phone}</div>
      </div>
    </div>
  );
}
