import { Order } from '../types';

const escapeHtml = (value: unknown) =>
  String(value ?? '').replace(/[&<>"']/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  } as Record<string, string>)[char] || char);

const money = (amount: number) =>
  `₹${amount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export const downloadOrderReceipt = (order: Order) => {
  const address = order.shippingAddress;
  const rows = order.items.map((item) =>
    `<tr><td>${escapeHtml(item.name)}${item.size ? ` · ${escapeHtml(item.size)}` : ''}${item.color ? ` · ${escapeHtml(item.color)}` : ''}</td><td>${item.quantity}</td><td>${money(item.price)}</td><td>${money(item.price * item.quantity)}</td></tr>`
  ).join('');
  const simulatedLabel = order.isSimulatedPayment ? ' (Sandbox — Non-Live Settlement)' : '';
  const receipt = `<!doctype html><html><head><meta charset="utf-8"><title>VYORA receipt ${escapeHtml(order.id)}</title><style>body{font:15px/1.55 Arial,sans-serif;color:#32101e;max-width:760px;margin:48px auto;padding:0 24px}header{display:flex;justify-content:space-between;align-items:start;border-bottom:1px solid #e8ddd5;padding-bottom:20px}.brand{font:32px Georgia,serif;letter-spacing:.12em}small,.muted{color:#786c68}h1{font:24px Georgia,serif}table{width:100%;border-collapse:collapse;margin:26px 0}th,td{text-align:left;padding:12px 8px;border-bottom:1px solid #eee6df}th{color:#80695c;font-size:12px;text-transform:uppercase}td:nth-child(n+2),th:nth-child(n+2){text-align:right}.totals{width:min(360px,100%);margin-left:auto}.totals div{display:flex;justify-content:space-between;padding:5px 0}.grand{font-weight:bold;font-size:18px;color:#5b112b;border-top:1px solid #c5a46d;margin-top:8px;padding-top:12px}@media print{body{margin:0 auto}}</style></head><body><header><div><div class="brand">VYORA</div><small>Order receipt</small></div><div><strong>Receipt ${escapeHtml(order.id)}</strong><br><span class="muted">${escapeHtml(order.date)}</span><br><span class="muted">Status: ${escapeHtml(order.status.replace(/_/g, ' '))}</span></div></header><h1>Order details</h1><p><strong>${escapeHtml(address.fullName)}</strong><br>${escapeHtml(address.street)}<br>${escapeHtml(address.city)}, ${escapeHtml(address.state)} ${escapeHtml(address.pincode)}<br>${escapeHtml(address.phone)}</p><table><thead><tr><th>Item</th><th>Qty</th><th>Price</th><th>Total</th></tr></thead><tbody>${rows}</tbody></table><div class="totals"><div><span>Subtotal</span><span>${money(order.subtotal)}</span></div>${order.discount + order.couponDiscount ? `<div><span>Discounts</span><span>−${money(order.discount + order.couponDiscount)}</span></div>` : ''}${order.giftWrap ? '<div><span>Gift wrap</span><span>₹99.00</span></div>' : ''}<div><span>Shipping</span><span>${order.deliveryFee ? money(order.deliveryFee) : 'Free'}</span></div><div class="grand"><span>Order total</span><span>${money(order.total)}</span></div></div><p class="muted">Payment: ${escapeHtml(order.paymentMethod)} · ${escapeHtml(order.paymentStatus)}${escapeHtml(simulatedLabel)}${order.paymentId ? `<br>Payment reference: ${escapeHtml(order.paymentId)}` : ''}</p></body></html>`;
  const file = new Blob([receipt], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(file);
  const downloadLink = document.createElement('a');
  downloadLink.href = url;
  downloadLink.download = `vyora-receipt-${order.id}.html`;
  downloadLink.click();
  URL.revokeObjectURL(url);
};
