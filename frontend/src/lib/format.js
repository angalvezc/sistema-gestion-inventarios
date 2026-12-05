// Formatos colombianos para cifras, dinero y fechas.
const number = new Intl.NumberFormat('es-CO');
const cop = new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 });
const date = new Intl.DateTimeFormat('es-CO', { day: 'numeric', month: 'short', year: 'numeric' });
const dateTime = new Intl.DateTimeFormat('es-CO', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

export const formatNumber = (n) => (n === null || n === undefined ? '—' : number.format(n));
export const formatCOP = (n) => (n === null || n === undefined ? '—' : cop.format(Number(n)));
export const formatDate = (iso) => (iso ? date.format(new Date(iso)) : '—');
export const formatDateTime = (iso) => (iso ? dateTime.format(new Date(iso)) : '—');
