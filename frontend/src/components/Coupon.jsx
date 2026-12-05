import './coupon.css';

// Cupón: cabecera tabulada + cuerpo + talón opcional separado por una perforación.
// Es el contenedor base de todas las pantallas (lo usan también los módulos de Andrés).
//   <Coupon tab="BOD-A · Manizales" stub={<Stamp status="LOW" />}>...</Coupon>
export default function Coupon({ tab, tabAction, stub, stubWidth, tone, as: Tag = 'section', className = '', children, ...rest }) {
  const classes = ['coupon', stub ? 'has-stub' : '', tone ? `tone-${tone}` : '', className].filter(Boolean).join(' ');
  return (
    <Tag className={classes} style={stubWidth ? { '--stub-w': stubWidth } : undefined} {...rest}>
      <div className="coupon-main">
        {(tab || tabAction) && (
          <div className="coupon-head">
            {tab && <span className="coupon-tab caps">{tab}</span>}
            {tabAction && <div className="coupon-head-action">{tabAction}</div>}
          </div>
        )}
        <div className="coupon-body">{children}</div>
      </div>
      {stub && <aside className="coupon-stub">{stub}</aside>}
    </Tag>
  );
}
