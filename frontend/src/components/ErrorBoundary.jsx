import React from 'react';
import { AlertTriangle, PhoneCall, ArrowLeft } from 'lucide-react';

export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, errorMessage: error?.message || 'Unexpected display error' };
  }

  componentDidCatch(error, info) {
    console.error('CampusBridge ErrorBoundary caught a render error:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="mx-auto max-w-2xl my-8 rounded-3xl border border-rose-200 bg-white p-6 sm:p-8 shadow-card space-y-5">
          <div className="flex items-start gap-3">
            <AlertTriangle className="h-6 w-6 text-rose-700 shrink-0 mt-0.5" aria-hidden="true" />
            <div className="space-y-1.5">
              <h1 className="text-lg font-extrabold text-navy-900">
                Something didn&apos;t load properly on this screen
              </h1>
              <p className="text-sm text-slate-700 leading-relaxed">
                Don&apos;t worry — your account and requests are safe. You can head back to Get Support or call a human helpline directly right now.
              </p>
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-3 text-xs">
            <div className="rounded-2xl border border-rose-200 bg-rose-50 p-3.5">
              <div className="font-bold text-navy-900">Tele-MANAS (24/7 National Helpline)</div>
              <div className="mt-1 flex items-center gap-1.5 font-extrabold text-rose-800">
                <PhoneCall className="h-3.5 w-3.5" aria-hidden="true" />
                14416 / 1-800-891-4416
              </div>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5">
              <div className="font-bold text-navy-900">Campus 24/7 Care Line (Demo)</div>
              <div className="mt-1 flex items-center gap-1.5 font-extrabold text-navy-900">
                <PhoneCall className="h-3.5 w-3.5 text-teal-700" aria-hidden="true" />
                Ext. 5555 · +91-80-4000-5555
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-3">
            <a
              href="/get-support"
              onClick={() => this.setState({ hasError: false, errorMessage: '' })}
              className="btn-primary inline-flex items-center gap-2 text-xs"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Back to Get Support
            </a>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
