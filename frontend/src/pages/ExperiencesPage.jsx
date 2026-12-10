import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { MessageSquareHeart, Quote, ShieldCheck } from 'lucide-react';
import { api } from '../api/client';

export default function ExperiencesPage() {
  const [experiences, setExperiences] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .getExperiences()
      .then(setExperiences)
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-navy-900">
            Student Voices · Moderated Anonymous Experiences
          </h1>
          <p className="text-sm text-slate-600">
            Real, consented stories shared anonymously after resolution — showing that asking for help here is safe.
          </p>
        </div>
        <Link to="/ask-privately" className="btn-primary shrink-0">
          Ask Privately Yourself
        </Link>
      </div>

      <div className="rounded-2xl border border-teal-200 bg-teal-50/60 p-4 flex items-start gap-3 text-xs text-teal-950">
        <ShieldCheck className="h-4 w-4 text-teal-700 mt-0.5 shrink-0" />
        <div>
          <strong>Consent &amp; Moderation Guarantee:</strong> Experiences are shared strictly on an
          optional opt-in basis after a student leaves feedback, scrubbed of identifying information,
          and reviewed by moderators before appearing here.
        </div>
      </div>

      {loading ? (
        <div className="grid md:grid-cols-3 gap-4">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-44 rounded-2xl bg-slate-200/70 animate-pulse" />
          ))}
        </div>
      ) : experiences.length === 0 ? (
        <div className="glass-card p-10 text-center space-y-2">
          <MessageSquareHeart className="h-8 w-8 text-teal-600 mx-auto" />
          <div className="text-sm font-bold text-navy-900">No shared stories yet</div>
          <p className="text-xs text-slate-500">
            Students can optionally share an anonymous experience when closing feedback on a resolved query.
          </p>
        </div>
      ) : (
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-5">
          {experiences.map((exp) => (
            <div key={exp.id} className="glass-card p-5 flex flex-col justify-between gap-4">
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded-full bg-teal-50 border border-teal-200 px-2.5 py-0.5 text-[11px] font-bold text-teal-800">
                    {exp.category_label}
                  </span>
                  <Quote className="h-4 w-4 text-teal-500" />
                </div>
                <p className="text-sm text-slate-700 leading-relaxed">“{exp.story}”</p>
              </div>
              <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
                <span className="font-semibold text-navy-900">Anonymous Student</span>
                <span className="rounded-full bg-slate-100 px-2 py-0.5 font-semibold text-slate-700">
                  {exp.helpful_tag}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
