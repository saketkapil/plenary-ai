"use client";

import { useEffect, useState, useCallback } from "react";
import { api, getErrorMessage } from "@/lib/api";
import { AdminUser, AdminUsersResponse } from "@/types";
import { motion, AnimatePresence } from "motion/react";
import {
  Search,
  Users,
  Shield,
  User as UserIcon,
  Loader2,
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  X,
  Video,
  Trash2,
} from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

export default function AdminUsersPage() {
  const [data, setData] = useState<AdminUsersResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [page, setPage] = useState(1);
  const [roleModal, setRoleModal] = useState<AdminUser | null>(null);
  const [deleteModal, setDeleteModal] = useState<AdminUser | null>(null);
  const [updating, setUpdating] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const fetchUsers = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params: Record<string, string | number> = { page, limit: 20 };
      if (search) params.q = search;
      if (roleFilter) params.role = roleFilter;
      const res = await api.get<AdminUsersResponse>("/admin/users", { params });
      setData(res.data);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [search, roleFilter, page]);

  useEffect(() => {
    fetchUsers();
  }, [fetchUsers]);

  const handleRoleUpdate = async (userId: number, newRole: string) => {
    setUpdating(true);
    setError(null);
    try {
      await api.patch(`/admin/users/${userId}/role`, { role: newRole });
      setSuccessMsg(`User role updated to ${newRole}.`);
      setTimeout(() => setSuccessMsg(null), 3500);
      setRoleModal(null);
      fetchUsers();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setUpdating(false);
    }
  };

  const handleDeleteUser = async (userId: number) => {
    setDeleting(true);
    setError(null);
    try {
      await api.delete(`/admin/users/${userId}`);
      setSuccessMsg("User account and all associated meetings deleted successfully.");
      setTimeout(() => setSuccessMsg(null), 3500);
      setDeleteModal(null);
      setRoleModal(null);
      fetchUsers();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setDeleting(false);
    }
  };

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    fetchUsers();
  };

  const formatDate = (dateStr: string) => {
    return new Date(dateStr).toLocaleDateString("en-US", {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  };

  return (
    <div className="space-y-5">
      {/* Search & Filter Bar */}
      <div className="flex flex-col sm:flex-row gap-3">
        <form onSubmit={handleSearch} className="flex-1 relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[var(--text-muted)]" />
          <Input
            type="text"
            placeholder="Search users by name or email..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-10 bg-[var(--bg-input)] border-[var(--border-color)] focus:border-amber-500 text-[var(--text-primary)]"
          />
        </form>
        <div className="flex gap-2">
          {[
            { value: "", label: "All" },
            { value: "user", label: "Users" },
            { value: "admin", label: "Admins" },
          ].map((role) => (
            <button
              key={role.value || "all"}
              onClick={() => {
                setRoleFilter(role.value);
                setPage(1);
              }}
              className={`px-4 py-2 rounded-xl text-xs font-semibold transition-all border cursor-pointer shadow-sm ${
                roleFilter === role.value
                  ? "bg-amber-500/15 text-amber-900 dark:text-amber-200 border-amber-500/50 shadow-amber-500/10 font-bold"
                  : "border-[var(--border-color)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:border-amber-500/40 hover:text-[var(--text-primary)] hover:bg-amber-500/5"
              }`}
            >
              {role.label}
            </button>
          ))}
        </div>
      </div>

      {/* Success Notification */}
      {successMsg && (
        <motion.div
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0 }}
          className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400 flex items-center justify-between shadow-sm"
        >
          <span>✓ {successMsg}</span>
          <button onClick={() => setSuccessMsg(null)} className="text-emerald-500 hover:text-emerald-300">
            <X className="h-3.5 w-3.5" />
          </button>
        </motion.div>
      )}

      {/* Error */}
      {error && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/5 p-4 flex items-center gap-3">
          <AlertTriangle className="h-5 w-5 text-rose-400 flex-shrink-0" />
          <p className="text-sm text-rose-400">{error}</p>
        </div>
      )}

      {/* Loading */}
      {loading && (
        <div className="flex items-center justify-center py-16">
          <Loader2 className="h-7 w-7 text-amber-500 animate-spin" />
        </div>
      )}

      {/* Users Table */}
      {!loading && data && (
        <>
          <div className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] backdrop-blur-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-[var(--border-color)] bg-[var(--bg-input)]/50">
                    <th className="text-left px-4 py-3 text-xs font-bold text-[var(--text-secondary)] uppercase tracking-wider">User</th>
                    <th className="text-left px-4 py-3 text-xs font-bold text-[var(--text-secondary)] uppercase tracking-wider">Email</th>
                    <th className="text-center px-4 py-3 text-xs font-bold text-[var(--text-secondary)] uppercase tracking-wider">Role</th>
                    <th className="text-center px-4 py-3 text-xs font-bold text-[var(--text-secondary)] uppercase tracking-wider">Meetings</th>
                    <th className="text-left px-4 py-3 text-xs font-bold text-[var(--text-secondary)] uppercase tracking-wider">Joined</th>
                    <th className="text-center px-4 py-3 text-xs font-bold text-[var(--text-secondary)] uppercase tracking-wider">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {data.users.map((user, idx) => (
                    <motion.tr
                      key={user.id}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: idx * 0.03 }}
                      className="border-b border-[var(--border-color)] hover:bg-amber-500/[0.03] transition-colors"
                    >
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 rounded-full bg-gradient-to-br from-[#9b2c2c] to-[#b45309] border border-amber-400/40 flex items-center justify-center font-bold text-xs text-amber-100 flex-shrink-0">
                            {user.full_name?.charAt(0)?.toUpperCase() || "U"}
                          </div>
                          <span className="font-semibold text-[var(--text-primary)] truncate max-w-[160px]">
                            {user.full_name}
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-[var(--text-secondary)] truncate max-w-[200px]">
                        {user.email}
                      </td>
                      <td className="px-4 py-3 text-center">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider ${
                            user.role === "admin"
                              ? "bg-amber-500/10 text-amber-400 border border-amber-500/25"
                              : "bg-[var(--bg-input)] text-[var(--text-secondary)] border border-[var(--border-color)]"
                          }`}
                        >
                          {user.role === "admin" ? <Shield size={11} /> : <UserIcon size={11} />}
                          {user.role}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-center">
                        <span className="inline-flex items-center gap-1 text-[var(--text-secondary)]">
                          <Video size={13} className="text-[var(--text-muted)]" />
                          {user.meeting_count}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-[var(--text-muted)] text-xs">
                        {formatDate(user.created_at)}
                      </td>
                      <td className="px-4 py-3 text-center">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            onClick={() => setRoleModal(user)}
                            className="px-2.5 py-1 rounded-lg text-[11px] font-semibold border border-[var(--border-color)] text-[var(--text-secondary)] hover:border-amber-500/30 hover:text-amber-400 hover:bg-amber-500/5 transition-all cursor-pointer"
                          >
                            Manage
                          </button>
                          <button
                            onClick={() => setDeleteModal(user)}
                            title="Delete User"
                            className="p-1 rounded-lg text-stone-400 hover:text-rose-500 hover:bg-rose-500/10 border border-transparent hover:border-rose-500/30 transition-all cursor-pointer"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </td>
                    </motion.tr>
                  ))}
                </tbody>
              </table>
            </div>

            {data.users.length === 0 && (
              <div className="py-16 text-center">
                <Users className="mx-auto h-10 w-10 text-[var(--text-muted)] mb-3" />
                <p className="text-sm text-[var(--text-secondary)]">No users found</p>
              </div>
            )}
          </div>

          {/* Pagination */}
          {data.total_pages > 1 && (
            <div className="flex items-center justify-between">
              <p className="text-xs text-[var(--text-muted)]">
                Showing {(page - 1) * 20 + 1}–{Math.min(page * 20, data.total)} of {data.total} users
              </p>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page <= 1}
                  onClick={() => setPage(page - 1)}
                  className="border-[var(--border-color)] text-[var(--text-secondary)]"
                >
                  <ChevronLeft size={14} />
                </Button>
                <span className="text-xs font-semibold text-[var(--text-primary)]">
                  {page} / {data.total_pages}
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page >= data.total_pages}
                  onClick={() => setPage(page + 1)}
                  className="border-[var(--border-color)] text-[var(--text-secondary)]"
                >
                  <ChevronRight size={14} />
                </Button>
              </div>
            </div>
          )}
        </>
      )}

      {/* Role Management Modal */}
      <AnimatePresence>
        {roleModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-md"
            onClick={(e) => {
              if (e.target === e.currentTarget && !updating) setRoleModal(null);
            }}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 8 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className="w-full max-w-sm rounded-2xl border border-[var(--border-color)] bg-[var(--bg-modal)] p-6 backdrop-blur-2xl shadow-2xl shadow-red-950/40"
            >
              <div className="flex items-center justify-between mb-5">
                <h3 className="font-serif text-lg font-bold text-[var(--text-primary)]">
                  Manage User
                </h3>
                <button
                  onClick={() => setRoleModal(null)}
                  className="rounded-lg p-1.5 text-[var(--text-muted)] hover:text-amber-200 hover:bg-amber-500/10 transition-colors cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="mb-5 p-3 rounded-xl border border-[var(--border-color)] bg-[var(--bg-input)]">
                <p className="font-semibold text-sm text-[var(--text-primary)]">{roleModal.full_name}</p>
                <p className="text-xs text-[var(--text-muted)]">{roleModal.email}</p>
                <p className="text-xs text-[var(--text-secondary)] mt-1">
                  Current role: <span className="font-bold text-amber-400">{roleModal.role}</span> · {roleModal.meeting_count} meeting(s)
                </p>
              </div>

              <div className="space-y-4">
                <div>
                  <p className="text-xs font-semibold text-[var(--text-secondary)] mb-2">Change Role</p>
                  <div className="flex gap-2.5">
                    <Button
                      onClick={() => handleRoleUpdate(roleModal.id, "user")}
                      disabled={roleModal.role === "user" || updating}
                      variant="outline"
                      className="flex-1 border-[var(--border-color)] text-[var(--text-secondary)] hover:bg-amber-500/10 disabled:opacity-40"
                    >
                      {updating ? <Loader2 className="h-4 w-4 animate-spin" /> : <UserIcon className="h-4 w-4" />}
                      <span className="ml-1.5">Set User</span>
                    </Button>
                    <Button
                      onClick={() => handleRoleUpdate(roleModal.id, "admin")}
                      disabled={roleModal.role === "admin" || updating}
                      className="flex-1 bg-gradient-to-r from-[#9b2c2c] via-[#b91c1c] to-[#b45309] hover:from-[#b91c1c] hover:to-[#d97706] text-white font-semibold shadow-lg shadow-red-950/40 border border-amber-500/35 disabled:opacity-40"
                    >
                      {updating ? <Loader2 className="h-4 w-4 animate-spin text-amber-200" /> : <Shield className="h-4 w-4 text-amber-200" />}
                      <span className="ml-1.5">Set Admin</span>
                    </Button>
                  </div>
                </div>

                <div className="pt-3 border-t border-[var(--border-color)]">
                  <p className="text-xs font-semibold text-rose-500 mb-2">Danger Zone</p>
                  <Button
                    onClick={() => {
                      const target = roleModal;
                      setRoleModal(null);
                      setDeleteModal(target);
                    }}
                    variant="outline"
                    className="w-full border-rose-500/30 bg-rose-500/5 text-rose-600 dark:text-rose-400 hover:bg-rose-500/15 hover:border-rose-500/50 cursor-pointer text-xs"
                  >
                    <Trash2 className="h-3.5 w-3.5 mr-2" />
                    Delete User Account
                  </Button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Delete User Confirmation Modal */}
      <AnimatePresence>
        {deleteModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-md"
            onClick={(e) => {
              if (e.target === e.currentTarget && !deleting) setDeleteModal(null);
            }}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 8 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className="w-full max-w-md rounded-2xl border border-rose-500/30 bg-[var(--bg-modal)] p-6 backdrop-blur-2xl shadow-2xl shadow-rose-950/40 space-y-4"
            >
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-rose-500/10 text-rose-500 border border-rose-500/20 flex-shrink-0">
                  <AlertTriangle className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="font-serif text-lg font-bold text-[var(--text-primary)]">
                    Delete User Account
                  </h3>
                  <p className="text-xs text-[var(--text-secondary)]">Permanent, irreversible action</p>
                </div>
              </div>

              <div className="p-3.5 rounded-xl border border-rose-500/20 bg-rose-500/5 text-xs text-[var(--text-secondary)] leading-relaxed space-y-1.5">
                <p>
                  Are you sure you want to permanently delete{" "}
                  <strong className="text-[var(--text-primary)]">{deleteModal.full_name}</strong> (
                  <span className="text-amber-600 dark:text-amber-400">{deleteModal.email}</span>)?
                </p>
                <p className="text-rose-600 dark:text-rose-400 font-medium">
                  ⚠️ This will permanently remove all {deleteModal.meeting_count} meeting(s), transcripts, AI summaries, and uploaded audio files associated with this account.
                </p>
              </div>

              <div className="flex gap-2.5 pt-2">
                <Button
                  onClick={() => setDeleteModal(null)}
                  disabled={deleting}
                  variant="outline"
                  className="flex-1 border-[var(--border-color)] text-[var(--text-secondary)] hover:bg-[var(--bg-input)]"
                >
                  Cancel
                </Button>
                <Button
                  onClick={() => handleDeleteUser(deleteModal.id)}
                  disabled={deleting}
                  className="flex-1 bg-gradient-to-r from-rose-700 to-red-800 hover:from-rose-800 hover:to-red-900 text-white font-semibold shadow-lg shadow-rose-950/40 border border-rose-500/40"
                >
                  {deleting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin mr-2" />
                      Deleting...
                    </>
                  ) : (
                    <>
                      <Trash2 className="h-4 w-4 mr-2" />
                      Delete Permanently
                    </>
                  )}
                </Button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
