import React from 'react';
import { CalendarDays, BookOpen, ArrowLeft } from 'lucide-react';
import { Link } from 'react-router-dom';

export default function NeutralExitPage() {
  return (
    <div className="min-h-screen bg-slate-50 text-slate-800">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-4 py-4">
          <div className="flex items-center gap-2.5">
            <BookOpen className="h-5 w-5 text-navy-900" aria-hidden="true" />
            <span className="text-base font-bold text-navy-900">Academic Calendar · Semester Schedule (Demo)</span>
          </div>
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Return to Portal
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 py-8 space-y-6">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
          <div className="flex items-center gap-2 text-navy-900">
            <CalendarDays className="h-5 w-5 text-teal-600" aria-hidden="true" />
            <h1 className="text-lg font-bold">Even Semester Academic Timetable</h1>
          </div>
          <p className="text-sm text-slate-600">
            Reference academic dates and examination windows for undergraduate and postgraduate programmes.
          </p>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
                  <th className="py-2.5 pr-4">Week</th>
                  <th className="py-2.5 pr-4">Milestone</th>
                  <th className="py-2.5">Department Notes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                <tr>
                  <td className="py-3 pr-4 font-semibold">Week 4</td>
                  <td className="py-3 pr-4">Course Add / Drop Window Closes</td>
                  <td className="py-3">Confirm elective registration with faculty advisor</td>
                </tr>
                <tr>
                  <td className="py-3 pr-4 font-semibold">Week 8</td>
                  <td className="py-3 pr-4">Mid-Semester Assessments</td>
                  <td className="py-3">Lab evaluations run during regular practical slots</td>
                </tr>
                <tr>
                  <td className="py-3 pr-4 font-semibold">Week 12</td>
                  <td className="py-3 pr-4">Project Milestone Submissions</td>
                  <td className="py-3">Upload PDF reports via department course portal</td>
                </tr>
                <tr>
                  <td className="py-3 pr-4 font-semibold">Week 16</td>
                  <td className="py-3 pr-4">End-Semester Examinations</td>
                  <td className="py-3">Admit cards issued 5 days prior by Exam Cell</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </main>
    </div>
  );
}
