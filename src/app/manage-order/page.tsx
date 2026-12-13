'use client';
import { Suspense, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { Package, MapPin, ArrowRight, CheckCircle, AlertCircle } from 'lucide-react';
import { INDIAN_STATES, SUPPORT_WHATSAPP } from '../../../lib/indianStates';

interface Address {
  name: string;
  address: string;
  city: string;
  state: string;
  pincode: string;
}

interface OrderInfo {
  id: number;
  status: string;
  date_created: string;
  total: string;
  payment_method_title: string;
  items: { name: string; quantity: number }[];
  shipping: Address;
  editable: boolean;
  reason?: string;
}

const inputClass =
  'w-full px-4 py-3 border border-[#9e734d]/30 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#9e734d]/50';
const labelClass = 'block text-sm font-medium text-[#2d2416] mb-2';
const buttonClass =
  'w-full bg-gradient-to-r from-[#9e734d] to-[#b8834f] text-white py-3 rounded-lg font-semibold hover:shadow-lg transition-all disabled:opacity-50 flex items-center justify-center gap-2';

const STATUS_LABEL: Record<string, string> = {
  pending: 'Awaiting payment',
  processing: 'Being prepared',
  'on-hold': 'On hold',
  completed: 'Shipped / Delivered',
  cancelled: 'Cancelled',
  refunded: 'Refunded',
  failed: 'Payment failed',
};

async function postJson<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new Error(data.error || 'Something went wrong, please try again');
  return data;
}

function ManageOrder() {
  const params = useSearchParams();
  const [lookup, setLookup] = useState({
    orderId: params.get('order') ?? '',
    email: params.get('email') ?? '',
    phone: '',
  });
  const [order, setOrder] = useState<OrderInfo | null>(null);
  const [form, setForm] = useState<Address | null>(null);
  const [editing, setEditing] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);

  const findOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    setSaved(false);
    try {
      const data = await postJson<OrderInfo>('/api/orders/lookup', lookup);
      setOrder(data);
      setForm(data.shipping);
      setEditing(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong');
    } finally {
      setLoading(false);
    }
  };

  const saveAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form || !order) return;
    setLoading(true);
    setError('');
    try {
      const data = await postJson<{ shipping: Address }>('/api/orders/address', {
        ...lookup,
        orderId: order.id,
        address: form,
      });
      setOrder({ ...order, shipping: data.shipping });
      setEditing(false);
      setSaved(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong');
    } finally {
      setLoading(false);
    }
  };

  const whatsappLink = order
    ? `https://wa.me/${SUPPORT_WHATSAPP}?text=${encodeURIComponent(
        `Hi, I want to change the delivery address for order #${order.id}.`
      )}`
    : `https://wa.me/${SUPPORT_WHATSAPP}`;

  const errorBox = error && (
    <div className="p-4 bg-red-50 border border-red-200 rounded-lg text-red-600 text-sm flex gap-2">
      <AlertCircle className="w-5 h-5 flex-shrink-0" />
      <span>{error}</span>
    </div>
  );

  /* Step 1: find the order */
  if (!order) {
    return (
      <form onSubmit={findOrder} className="space-y-6">
        {errorBox}
        <div>
          <label className={labelClass}>Order Number</label>
          <input
            className={inputClass}
            inputMode="numeric"
            placeholder="e.g. 1354"
            value={lookup.orderId}
            onChange={(e) => setLookup({ ...lookup, orderId: e.target.value })}
            required
          />
        </div>
        <div>
          <label className={labelClass}>Email used on the order</label>
          <input
            className={inputClass}
            type="email"
            autoComplete="email"
            value={lookup.email}
            onChange={(e) => setLookup({ ...lookup, email: e.target.value })}
            required
          />
        </div>
        <div>
          <label className={labelClass}>Phone number used on the order</label>
          <input
            className={inputClass}
            inputMode="numeric"
            autoComplete="tel"
            placeholder="10-digit mobile number"
            value={lookup.phone}
            onChange={(e) => setLookup({ ...lookup, phone: e.target.value })}
            required
          />
        </div>
        <button type="submit" disabled={loading} className={buttonClass}>
          {loading ? 'Finding your order...' : 'Find My Order'}
          <ArrowRight className="w-5 h-5" />
        </button>
      </form>
    );
  }

  /* Step 2: show the order, and the address form when allowed */
  return (
    <div className="space-y-6">
      {errorBox}
      {saved && (
        <div className="p-4 bg-green-50 border border-green-200 rounded-lg text-green-700 text-sm flex gap-2">
          <CheckCircle className="w-5 h-5 flex-shrink-0" />
          <span>Delivery address updated. We&apos;ll ship to the new address.</span>
        </div>
      )}

      <div>
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-[#2d2416] flex items-center gap-2">
            <Package className="w-5 h-5 text-[#9e734d]" /> Order #{order.id}
          </h2>
          <span className="text-xs px-3 py-1 rounded-full bg-white border border-[#9e734d]/30 text-[#2d2416]">
            {STATUS_LABEL[order.status] ?? order.status}
          </span>
        </div>
        <p className="text-sm text-gray-600 mt-1">
          {new Date(order.date_created).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })}
          {' · '}₹{order.total} · {order.payment_method_title}
        </p>
        <ul className="mt-3 text-sm text-gray-700 space-y-1">
          {order.items.map((i, idx) => (
            <li key={idx}>
              {i.quantity} × {i.name}
            </li>
          ))}
        </ul>
      </div>

      {!editing ? (
        <div className="space-y-4">
          <div className="p-4 bg-white rounded-lg border border-[#9e734d]/20">
            <p className="text-sm font-medium text-[#2d2416] flex items-center gap-2 mb-1">
              <MapPin className="w-4 h-4 text-[#9e734d]" /> Delivery address
            </p>
            <p className="text-sm text-gray-700">
              {order.shipping.name}
              <br />
              {order.shipping.address}
              <br />
              {order.shipping.city}, {order.shipping.state} - {order.shipping.pincode}
            </p>
          </div>

          {order.editable ? (
            <button type="button" className={buttonClass} onClick={() => setEditing(true)}>
              Change Delivery Address <ArrowRight className="w-5 h-5" />
            </button>
          ) : (
            <div className="space-y-3">
              <p className="text-sm text-gray-700">{order.reason}</p>
              <a href={whatsappLink} target="_blank" rel="noopener noreferrer" className={buttonClass}>
                Contact us on WhatsApp
              </a>
            </div>
          )}
        </div>
      ) : (
        form && (
          <form onSubmit={saveAddress} className="space-y-4">
            <div>
              <label className={labelClass}>Full Name</label>
              <input
                className={inputClass}
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                required
              />
            </div>
            <div>
              <label className={labelClass}>Address (house no., street, area, landmark)</label>
              <textarea
                className={`${inputClass} resize-none`}
                rows={3}
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                required
              />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className={labelClass}>City</label>
                <input
                  className={inputClass}
                  value={form.city}
                  onChange={(e) => setForm({ ...form, city: e.target.value })}
                  required
                />
              </div>
              <div>
                <label className={labelClass}>Pincode</label>
                <input
                  className={inputClass}
                  inputMode="numeric"
                  maxLength={6}
                  value={form.pincode}
                  onChange={(e) => setForm({ ...form, pincode: e.target.value.replace(/\D/g, '') })}
                  required
                />
              </div>
            </div>
            <div>
              <label className={labelClass}>State</label>
              <select
                className={inputClass}
                value={form.state}
                onChange={(e) => setForm({ ...form, state: e.target.value })}
                required
              >
                <option value="">Select State</option>
                {INDIAN_STATES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
            <button type="submit" disabled={loading} className={buttonClass}>
              {loading ? 'Saving...' : 'Save New Address'}
            </button>
            <button
              type="button"
              className="w-full text-sm text-gray-600 hover:underline"
              onClick={() => {
                setEditing(false);
                setForm(order.shipping);
                setError('');
              }}
            >
              Cancel
            </button>
          </form>
        )
      )}

      <button
        type="button"
        className="w-full text-sm text-[#9e734d] hover:underline"
        onClick={() => {
          setOrder(null);
          setSaved(false);
          setError('');
        }}
      >
        Look up another order
      </button>
    </div>
  );
}

export default function ManageOrderPage() {
  return (
    <div className="min-h-screen bg-white flex items-center justify-center px-4 py-12">
      <div className="max-w-md w-full">
        <div className="text-center mb-8">
          <h1 className="text-3xl font-light text-[#2d2416] mb-2">Manage Your Order</h1>
          <p className="text-gray-600">Check your order or change the delivery address before it ships</p>
        </div>
        <div className="bg-[#fdf6e9] border border-[#9e734d]/20 rounded-2xl p-6 sm:p-8 shadow-lg">
          <Suspense fallback={<p className="text-center text-gray-600">Loading...</p>}>
            <ManageOrder />
          </Suspense>
        </div>
        <p className="text-center text-sm text-gray-600 mt-6">
          Need help?{' '}
          <Link href="/contact" className="text-[#9e734d] font-semibold hover:underline">
            Contact us
          </Link>
        </p>
      </div>
    </div>
  );
}
