import React, { useEffect, useState } from 'react';
import { CalendarDays, CheckCircle2, Clock, Lock, MapPin, Plus, Unlock, Users, X } from 'lucide-react';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';

export default function EventsPage() {
  const { user, showToast, refreshNotifications } = useAuth();
  const [events, setEvents] = useState([]);
  const [filter, setFilter] = useState('ALL');
  const [selectedEvent, setSelectedEvent] = useState(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [loading, setLoading] = useState(true);

  const canManage = ['staff', 'admin'].includes(user?.role);

  const [newEvent, setNewEvent] = useState({
    title: '',
    event_type: 'Workshop',
    organizer: user?.department_name || 'CSE Department',
    description: '',
    venue: '',
    event_date: '2026-12-22',
    event_time: '2:00 PM – 4:00 PM',
    registration_deadline: '2026-12-20',
    capacity: 80,
    is_registration_open: true,
    highlight_badge: 'Official Dept Event',
  });

  const loadEvents = async () => {
    try {
      const list = await api.getEvents(filter);
      setEvents(list);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadEvents();
  }, [filter]);

  const handleRegisterToggle = async (ev) => {
    try {
      const res = await api.toggleEventRegister(ev.id);
      setEvents((prev) => prev.map((item) => (item.id === ev.id ? res.event : item)));
      if (selectedEvent?.id === ev.id) {
        setSelectedEvent(res.event);
      }
      await refreshNotifications();
      showToast(
        res.registered
          ? `Registered for ${ev.title}! Confirmation added to notifications.`
          : `Cancelled registration for ${ev.title}.`
      );
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleCreateEvent = async (e) => {
    e.preventDefault();
    try {
      await api.createEvent({
        ...newEvent,
        capacity: Number(newEvent.capacity),
      });
      setShowCreateModal(false);
      setNewEvent({
        title: '',
        event_type: 'Workshop',
        organizer: user?.department_name || 'CSE Department',
        description: '',
        venue: '',
        event_date: '2026-12-22',
        event_time: '2:00 PM – 4:00 PM',
        registration_deadline: '2026-12-20',
        capacity: 80,
        is_registration_open: true,
        highlight_badge: 'Official Dept Event',
      });
      await loadEvents();
      showToast('Event published and students notified!');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleToggleEventOpen = async (ev) => {
    try {
      const updated = await api.updateEventStatus(ev.id, !ev.is_registration_open);
      setEvents((prev) => prev.map((item) => (item.id === ev.id ? updated : item)));
      if (selectedEvent?.id === ev.id) setSelectedEvent(updated);
      showToast(
        updated.is_registration_open
          ? `Opened registration for ${ev.title}.`
          : `Closed registration for ${ev.title}.`
      );
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-navy-900">
            Recent Happenings · Events &amp; Announcements
          </h1>
          <p className="text-sm text-slate-600">
            {canManage
              ? 'Publish campus workshops, competitions, or deadlines and open/close student registrations.'
              : 'One central place for workshops, competitions, club activities & official campus deadlines.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canManage && (
            <button onClick={() => setShowCreateModal(true)} className="btn-primary text-xs">
              <Plus className="h-4 w-4" />
              Add Event / Announcement
            </button>
          )}
        </div>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {['ALL', 'Competition', 'Workshop', 'Club Activity', 'Deadline'].map((t) => (
          <button
            key={t}
            onClick={() => setFilter(t)}
            className={`rounded-xl px-3 py-1.5 text-xs font-bold border transition ${
              filter === t
                ? 'border-navy-900 bg-navy-900 text-white'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            {t === 'ALL' ? 'All Updates' : t}
          </button>
        ))}
      </div>

      <div className="grid md:grid-cols-2 gap-5">
        {loading ? (
          [1, 2].map((i) => <div key={i} className="h-52 rounded-2xl bg-slate-200/70 animate-pulse" />)
        ) : events.length === 0 ? (
          <div className="md:col-span-2 glass-card p-8 text-center text-sm text-slate-500">
            No upcoming events in this category.
          </div>
        ) : (
          events.map((ev) => (
            <div key={ev.id} className="glass-card p-5 sm:p-6 flex flex-col justify-between gap-4">
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="rounded-full bg-teal-50 border border-teal-200 px-2.5 py-0.5 text-[11px] font-bold text-teal-800">
                    {ev.event_type}
                  </span>
                  <div className="flex items-center gap-2">
                    {!ev.is_registration_open && (
                      <span className="rounded-full bg-slate-100 border border-slate-200 px-2.5 py-0.5 text-[11px] font-bold text-slate-600">
                        Registration Closed
                      </span>
                    )}
                    {ev.highlight_badge && (
                      <span className="rounded-full bg-amber-50 border border-amber-200 px-2.5 py-0.5 text-[11px] font-bold text-amber-800">
                        {ev.highlight_badge}
                      </span>
                    )}
                  </div>
                </div>

                <div>
                  <h3 className="text-lg font-extrabold text-navy-900">{ev.title}</h3>
                  <div className="text-xs font-semibold text-teal-700 mt-0.5">
                    Organized by {ev.organizer}
                  </div>
                </div>

                <p className="text-xs text-slate-600 leading-relaxed">{ev.description}</p>

                <div className="grid sm:grid-cols-2 gap-2 text-xs text-slate-600 pt-1">
                  <div className="flex items-center gap-1.5">
                    <CalendarDays className="h-3.5 w-3.5 text-teal-600 shrink-0" />
                    <span>{ev.event_date}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Clock className="h-3.5 w-3.5 text-teal-600 shrink-0" />
                    <span>{ev.event_time}</span>
                  </div>
                  <div className="flex items-center gap-1.5 sm:col-span-2">
                    <MapPin className="h-3.5 w-3.5 text-teal-600 shrink-0" />
                    <span>{ev.venue}</span>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-600">
                  <Users className="h-3.5 w-3.5 text-slate-400" />
                  {ev.is_registration_open
                    ? `${ev.registered_count} / ${ev.capacity} registered`
                    : `${ev.registered_count} registered · Closed`}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setSelectedEvent(ev)}
                    className="btn-secondary text-xs py-2"
                  >
                    Details
                  </button>

                  {canManage ? (
                    <button
                      onClick={() => handleToggleEventOpen(ev)}
                      className={ev.is_registration_open ? 'btn-navy text-xs py-2' : 'btn-primary text-xs py-2'}
                    >
                      {ev.is_registration_open ? (
                        <>
                          <Lock className="h-3.5 w-3.5" />
                          Close Event
                        </>
                      ) : (
                        <>
                          <Unlock className="h-3.5 w-3.5" />
                          Reopen Event
                        </>
                      )}
                    </button>
                  ) : (
                    ev.is_registration_open && (
                      <button
                        onClick={() => handleRegisterToggle(ev)}
                        className={ev.is_registered ? 'btn-navy text-xs py-2' : 'btn-primary text-xs py-2'}
                      >
                        {ev.is_registered ? (
                          <>
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Registered
                          </>
                        ) : (
                          'Register Now'
                        )}
                      </button>
                    )
                  )}
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Create Event Modal (Faculty / Staff / Admin) */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-navy-950/60 p-4 backdrop-blur-sm">
          <div className="glass-card max-w-lg w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-navy-900">Publish New Event / Announcement</h3>
              <button onClick={() => setShowCreateModal(false)} className="p-1 rounded-lg hover:bg-slate-100">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleCreateEvent} className="space-y-3">
              <input
                type="text"
                required
                placeholder="Event or Announcement Title"
                value={newEvent.title}
                onChange={(e) => setNewEvent({ ...newEvent, title: e.target.value })}
                className="input-field"
              />
              <div className="grid grid-cols-2 gap-3">
                <select
                  value={newEvent.event_type}
                  onChange={(e) => setNewEvent({ ...newEvent, event_type: e.target.value })}
                  className="input-field"
                >
                  <option value="Workshop">Workshop</option>
                  <option value="Competition">Competition</option>
                  <option value="Club Activity">Club Activity</option>
                  <option value="Announcement">Announcement</option>
                  <option value="Deadline">Deadline</option>
                </select>
                <input
                  type="text"
                  required
                  placeholder="Organizer"
                  value={newEvent.organizer}
                  onChange={(e) => setNewEvent({ ...newEvent, organizer: e.target.value })}
                  className="input-field"
                />
              </div>
              <div className="grid grid-cols-3 gap-3">
                <input
                  type="date"
                  required
                  value={newEvent.event_date}
                  onChange={(e) => setNewEvent({ ...newEvent, event_date: e.target.value })}
                  className="input-field"
                />
                <input
                  type="text"
                  required
                  placeholder="Time"
                  value={newEvent.event_time}
                  onChange={(e) => setNewEvent({ ...newEvent, event_time: e.target.value })}
                  className="input-field"
                />
                <input
                  type="number"
                  required
                  min={1}
                  placeholder="Capacity"
                  value={newEvent.capacity}
                  onChange={(e) => setNewEvent({ ...newEvent, capacity: e.target.value })}
                  className="input-field"
                />
              </div>
              <input
                type="text"
                required
                placeholder="Venue (e.g. Seminar Hall A)"
                value={newEvent.venue}
                onChange={(e) => setNewEvent({ ...newEvent, venue: e.target.value })}
                className="input-field"
              />
              <textarea
                rows={3}
                required
                placeholder="Event description & who should attend..."
                value={newEvent.description}
                onChange={(e) => setNewEvent({ ...newEvent, description: e.target.value })}
                className="input-field"
              />
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setShowCreateModal(false)} className="btn-secondary">
                  Cancel
                </button>
                <button type="submit" className="btn-primary">
                  Publish &amp; Notify Students
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {selectedEvent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-navy-950/60 p-4 backdrop-blur-sm">
          <div className="glass-card max-w-lg w-full p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="text-xs font-bold text-teal-700">{selectedEvent.event_type}</span>
                <h3 className="text-lg font-extrabold text-navy-900">{selectedEvent.title}</h3>
                <p className="text-xs text-slate-500">{selectedEvent.organizer}</p>
              </div>
              <button onClick={() => setSelectedEvent(null)} className="p-1 rounded-lg hover:bg-slate-100">
                <X className="h-5 w-5" />
              </button>
            </div>
            <p className="text-sm text-slate-700 leading-relaxed">{selectedEvent.description}</p>
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 text-xs space-y-1.5 text-slate-700">
              <div>
                <strong>Date &amp; Time:</strong> {selectedEvent.event_date} · {selectedEvent.event_time}
              </div>
              <div>
                <strong>Venue:</strong> {selectedEvent.venue}
              </div>
              {selectedEvent.registration_deadline && (
                <div>
                  <strong>Registration Deadline:</strong> {selectedEvent.registration_deadline}
                </div>
              )}
            </div>
            <div className="flex justify-end gap-2">
              <button onClick={() => setSelectedEvent(null)} className="btn-secondary text-xs">
                Close
              </button>
              {!canManage && selectedEvent.is_registration_open && (
                <button
                  onClick={() => handleRegisterToggle(selectedEvent)}
                  className={selectedEvent.is_registered ? 'btn-navy text-xs' : 'btn-primary text-xs'}
                >
                  {selectedEvent.is_registered ? 'Cancel Registration' : 'Confirm Registration'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
