import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  AtSign,
  Award,
  BadgeCheck,
  Flag,
  HelpCircle,
  MessageCircle,
  Plus,
  Send,
  ShieldCheck,
  ThumbsUp,
  Users,
  X,
} from 'lucide-react';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';

export default function CommunityPage() {
  const { user, showToast, refreshNotifications } = useAuth();
  const [searchParams] = useSearchParams();
  const initialTab = searchParams.get('tab') === 'tagged' && user?.role === 'mentor' ? 'tagged' : 'discussions';
  const [tab, setTab] = useState(initialTab); // discussions | tagged | faqs | mentors
  const [posts, setPosts] = useState([]);
  const [mentors, setMentors] = useState([]);
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [showComposer, setShowComposer] = useState(false);

  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [category, setCategory] = useState('Fresher Doubts');
  const [isAnonymous, setIsAnonymous] = useState(true);
  const [taggedMentorId, setTaggedMentorId] = useState('');

  const [replyDrafts, setReplyDrafts] = useState({});
  const [reportTarget, setReportTarget] = useState(null);
  const [reportReason, setReportReason] = useState('');

  const loadData = async () => {
    try {
      const [postList, mentorList] = await Promise.all([
        api.getPosts({
          category: categoryFilter,
          faq_only: tab === 'faqs',
          tagged_to_me: tab === 'tagged',
        }),
        api.getMentors(),
      ]);
      setPosts(postList);
      setMentors(mentorList);
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  useEffect(() => {
    loadData();
  }, [tab, categoryFilter]);

  const handleCreatePost = async (e) => {
    e.preventDefault();
    try {
      await api.createPost({
        title,
        body,
        category,
        is_anonymous: isAnonymous,
        tagged_mentor_id: taggedMentorId ? Number(taggedMentorId) : null,
      });
      setTitle('');
      setBody('');
      setTaggedMentorId('');
      setShowComposer(false);
      await loadData();
      await refreshNotifications();
      showToast('Posted to Ask Seniors community!');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleReply = async (postId) => {
    const text = (replyDrafts[postId] || '').trim();
    if (!text) return;
    try {
      await api.addComment(postId, {
        body: text,
        is_anonymous: false,
        is_official_info: ['staff', 'admin'].includes(user?.role),
      });
      setReplyDrafts((prev) => ({ ...prev, [postId]: '' }));
      await loadData();
      showToast('Reply added!');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleVote = async (targetType, targetId) => {
    try {
      await api.toggleVote(targetType, targetId);
      await loadData();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handlePromoteFaq = async (postId) => {
    try {
      const res = await api.promoteFaq(postId);
      await loadData();
      showToast(res.is_faq ? 'Promoted to Campus FAQ!' : 'Removed from FAQ.');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleReportSubmit = async (e) => {
    e.preventDefault();
    if (!reportTarget) return;
    try {
      await api.reportPost(reportTarget.id, reportReason);
      setReportTarget(null);
      setReportReason('');
      await loadData();
      showToast('Post reported to moderators. Thank you for keeping the community safe.');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const canPromoteFaq = ['mentor', 'staff', 'admin'].includes(user?.role);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-navy-900">
            Ask Seniors · Student Community &amp; Mentors
          </h1>
          <p className="text-sm text-slate-600">
            Fresher doubts, exam prep tips &amp; student-life guidance — with clear separation between peer opinions and official rules.
          </p>
        </div>
        <button onClick={() => setShowComposer(true)} className="btn-primary shrink-0">
          <Plus className="h-4 w-4" />
          Ask Seniors a Doubt
        </button>
      </div>

      {/* Trust Banner */}
      <div className="rounded-2xl border border-indigo-200 bg-indigo-50/60 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-indigo-950">
        <div className="flex items-start gap-2.5">
          <ShieldCheck className="h-4 w-4 text-indigo-600 mt-0.5 shrink-0" />
          <div>
            <strong>Peer Guidance vs. Official Policy:</strong> Senior advice is labelled{' '}
            <span className="font-semibold">Peer / Mentor Guidance</span>. Official institutional rules carry an{' '}
            <span className="font-semibold text-teal-800">Official College Info</span> badge. Be kind, respectful, and never share private data.
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex flex-wrap rounded-xl bg-white border border-slate-200 p-1">
          {[
            { id: 'discussions', label: 'All Discussions', icon: MessageCircle },
            ...(user?.role === 'mentor'
              ? [{ id: 'tagged', label: 'Tagged to Me', icon: AtSign }]
              : []),
            { id: 'faqs', label: 'Promoted FAQs', icon: HelpCircle },
            { id: 'mentors', label: 'Student Council & Mentors', icon: Users },
          ].map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold transition ${
                  tab === t.id ? 'bg-navy-900 text-white' : 'text-slate-600 hover:text-navy-900'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>

        {tab !== 'mentors' && (
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="input-field w-auto py-2 text-xs"
          >
            <option value="ALL">All Categories</option>
            <option value="Fresher Doubts">Fresher Doubts</option>
            <option value="Exam Prep">Exam Prep</option>
            <option value="Clubs & Hackathons">Clubs &amp; Hackathons</option>
            <option value="Campus Life">Campus Life</option>
          </select>
        )}
      </div>

      {/* Directory Tab */}
      {tab === 'mentors' ? (
        <div className="grid md:grid-cols-2 gap-4">
          {mentors.map((m) => (
            <div key={m.id} className="glass-card p-5 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div
                    className="flex h-11 w-11 items-center justify-center rounded-2xl text-sm font-bold text-white"
                    style={{ backgroundColor: m.avatar_color }}
                  >
                    {m.full_name.slice(0, 2).toUpperCase()}
                  </div>
                  <div>
                    <div className="flex items-center gap-1.5">
                      <h3 className="text-sm font-bold text-navy-900">{m.full_name}</h3>
                      <BadgeCheck className="h-4 w-4 text-teal-600" />
                    </div>
                    <div className="text-xs font-semibold text-teal-700">{m.council_role}</div>
                    <div className="text-[11px] text-slate-500">
                      {m.branch} · Year {m.year} · {m.email}
                    </div>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-200 px-2.5 py-0.5 text-[11px] font-bold text-amber-800">
                  <Award className="h-3 w-3" />
                  {m.helpful_points} pts
                </span>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">{m.mentor_bio}</p>
              <button
                onClick={() => {
                  setTaggedMentorId(String(m.id));
                  setShowComposer(true);
                }}
                className="btn-secondary text-xs py-2"
              >
                Ask &amp; Tag {m.full_name.split(' ')[0]}
              </button>
            </div>
          ))}
        </div>
      ) : (
        <div className="space-y-4">
          {posts.map((post) => (
            <div key={post.id} className="glass-card p-5 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-slate-700">
                      {post.category}
                    </span>
                    {post.is_faq && (
                      <span className="rounded-full bg-teal-600 px-2.5 py-0.5 text-[11px] font-bold text-white">
                        ★ Campus FAQ
                      </span>
                    )}
                    {post.tagged_mentor && (
                      <span className="rounded-full bg-indigo-50 border border-indigo-200 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-800">
                        Tagged: @{post.tagged_mentor.full_name}
                      </span>
                    )}
                    {post.is_reported && (
                      <span className="rounded-full bg-rose-50 border border-rose-200 px-2.5 py-0.5 text-[11px] font-semibold text-rose-700">
                        Flagged for Review
                      </span>
                    )}
                  </div>
                  <h3 className="text-base font-extrabold text-navy-900">{post.title}</h3>
                  <div className="text-xs text-slate-500">
                    Posted by <strong>{post.author_name}</strong> ({post.author_badge})
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => handleVote('post', post.id)}
                    className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                      post.user_upvoted
                        ? 'border-teal-600 bg-teal-600 text-white'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-teal-300'
                    }`}
                  >
                    <ThumbsUp className="h-3.5 w-3.5" />
                    {post.upvotes}
                  </button>
                  {canPromoteFaq && (
                    <button
                      onClick={() => handlePromoteFaq(post.id)}
                      className="btn-secondary text-xs py-1.5 px-3"
                    >
                      {post.is_faq ? 'Unpin FAQ' : 'Promote to FAQ'}
                    </button>
                  )}
                  <button
                    onClick={() => setReportTarget(post)}
                    title="Report inappropriate content"
                    className="rounded-xl border border-slate-200 p-1.5 text-slate-400 hover:text-rose-600 hover:border-rose-200"
                  >
                    <Flag className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <p className="text-sm text-slate-700 leading-relaxed">{post.body}</p>

              {post.verified_official_note && (
                <div className="rounded-xl border border-teal-200 bg-teal-50/70 px-3.5 py-2.5 text-xs text-teal-900">
                  <strong>Official College Info:</strong> {post.verified_official_note}
                </div>
              )}

              {/* Replies */}
              <div className="space-y-2.5 pt-2 border-t border-slate-100">
                {post.comments.map((c) => (
                  <div
                    key={c.id}
                    className={`rounded-xl border p-3.5 text-xs space-y-1.5 ${
                      c.is_official_info
                        ? 'border-teal-200 bg-teal-50/50'
                        : c.is_verified_answer
                        ? 'border-indigo-200 bg-indigo-50/40'
                        : 'border-slate-200 bg-slate-50/60'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-navy-900">{c.author_name}</span>
                        <span className="text-slate-500">({c.author_role})</span>
                        {c.is_official_info ? (
                          <span className="rounded-full bg-teal-700 px-2 py-0.5 text-[10px] font-bold text-white">
                            Official College Info
                          </span>
                        ) : c.is_verified_answer ? (
                          <span className="rounded-full bg-indigo-600 px-2 py-0.5 text-[10px] font-bold text-white">
                            Senior Mentor Guidance
                          </span>
                        ) : (
                          <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-semibold text-slate-700">
                            Peer Opinion
                          </span>
                        )}
                      </div>
                      <button
                        onClick={() => handleVote('comment', c.id)}
                        className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-bold border ${
                          c.user_upvoted
                            ? 'border-teal-600 bg-teal-600 text-white'
                            : 'border-slate-200 bg-white text-slate-700'
                        }`}
                      >
                        <ThumbsUp className="h-3 w-3" />
                        Helpful ({c.upvotes})
                      </button>
                    </div>
                    <p className="text-slate-700 leading-relaxed">{c.body}</p>
                  </div>
                ))}

                <div className="flex gap-2 pt-1">
                  <input
                    type="text"
                    value={replyDrafts[post.id] || ''}
                    onChange={(e) =>
                      setReplyDrafts((prev) => ({ ...prev, [post.id]: e.target.value }))
                    }
                    placeholder="Write a helpful reply..."
                    className="input-field flex-1 py-2 text-xs"
                  />
                  <button
                    onClick={() => handleReply(post.id)}
                    className="btn-navy text-xs py-2"
                  >
                    <Send className="h-3.5 w-3.5" />
                    Reply
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* New Post Modal */}
      {showComposer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-navy-950/60 p-4 backdrop-blur-sm">
          <div className="glass-card max-w-lg w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-navy-900">Ask Seniors &amp; Peers</h3>
              <button onClick={() => setShowComposer(false)} className="p-1 hover:bg-slate-100 rounded-lg">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleCreatePost} className="space-y-3">
              <label className="flex items-center justify-between rounded-xl border border-teal-200 bg-teal-50/60 p-3 cursor-pointer">
                <span className="text-xs font-bold text-navy-900">
                  Post Anonymously (Hide my name from community)
                </span>
                <input
                  type="checkbox"
                  checked={isAnonymous}
                  onChange={(e) => setIsAnonymous(e.target.checked)}
                  className="h-4 w-4 text-teal-600 rounded"
                />
              </label>

              <input
                type="text"
                required
                minLength={4}
                placeholder="Question title (e.g. How do internal marks work?)"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="input-field"
              />

              <div className="grid grid-cols-2 gap-3">
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="input-field"
                >
                  <option value="Fresher Doubts">Fresher Doubts</option>
                  <option value="Exam Prep">Exam Prep</option>
                  <option value="Clubs & Hackathons">Clubs &amp; Hackathons</option>
                  <option value="Campus Life">Campus Life</option>
                </select>
                <select
                  value={taggedMentorId}
                  onChange={(e) => setTaggedMentorId(e.target.value)}
                  className="input-field"
                >
                  <option value="">Tag a Mentor / Rep (Optional)</option>
                  {mentors.map((m) => (
                    <option key={m.id} value={m.id}>
                      @{m.full_name} ({m.branch})
                    </option>
                  ))}
                </select>
              </div>

              <textarea
                required
                minLength={6}
                rows={4}
                placeholder="Share your doubt clearly — seniors and mentors are here to help without judgment."
                value={body}
                onChange={(e) => setBody(e.target.value)}
                className="input-field"
              />

              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setShowComposer(false)} className="btn-secondary">
                  Cancel
                </button>
                <button type="submit" className="btn-primary">
                  Post to Community
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Report Modal */}
      {reportTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-navy-950/60 p-4 backdrop-blur-sm">
          <div className="glass-card max-w-md w-full p-6 space-y-4">
            <h3 className="text-base font-extrabold text-navy-900">Report Post for Moderation</h3>
            <form onSubmit={handleReportSubmit} className="space-y-3">
              <textarea
                required
                rows={3}
                value={reportReason}
                onChange={(e) => setReportReason(e.target.value)}
                placeholder="Why does this post violate community guidelines?"
                className="input-field"
              />
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setReportTarget(null)} className="btn-secondary">
                  Cancel
                </button>
                <button type="submit" className="btn-primary bg-rose-600 hover:bg-rose-700">
                  Submit Report
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
