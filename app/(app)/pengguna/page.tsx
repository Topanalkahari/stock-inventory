"use client";

import { useMemo, useState } from "react";
import { useAuth } from "@/components/auth-provider";
import { useStore } from "@/components/store-provider";
import { useToast } from "@/components/toast-provider";
import {
  Avatar,
  Button,
  Field,
  PageHeader,
  Sheet,
} from "@/components/ui";
import { Icon } from "@/components/icon";
import { canManageUsers } from "@/lib/inventory";
import { formatActivityTime } from "@/lib/format";
import {
  ROLE_LABEL,
  ROLE_SHORT,
  type Role,
  type User,
} from "@/lib/types";

const roleAccess: Record<
  Role,
  { scope: string; permissions: string[] }
> = {
  ADMIN: {
    scope: "Akses penuh",
    permissions: [
      "Master produk, kategori, dan harga",
      "Undang pengguna dan atur peran",
      "Catat stok masuk dan stok keluar",
      "Lihat HPP, invoice, dan profit di Mutasi stok",
    ],
  },
  WAREHOUSE: {
    scope: "Operasional gudang",
    permissions: [
      "Tambah dan ubah master produk",
      "Catat stok masuk (PO / restock)",
      "Pantau peringatan stok",
    ],
  },
  SALES: {
    scope: "Penjualan & tagihan",
    permissions: [
      "Lihat ketersediaan stok",
      "Catat stok keluar dan invoice",
      "Lihat HPP dan profit transaksi",
    ],
  },
};

export default function PenggunaPage() {
  const { users, createUser, updateUserRole, toggleUserActive } = useStore();
  const { user } = useAuth();
  const { notify } = useToast();
  const allowed = canManageUsers(user?.role);

  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteName, setInviteName] = useState("");
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<Role>("WAREHOUSE");
  const [inviteError, setInviteError] = useState("");
  const [emailError, setEmailError] = useState("");

  const [managed, setManaged] = useState<User | null>(null);
  const [managedRole, setManagedRole] = useState<Role>("WAREHOUSE");
  const [managedActive, setManagedActive] = useState(true);
  const [manageError, setManageError] = useState("");
  const [inviteBusy, setInviteBusy] = useState(false);
  const [manageBusy, setManageBusy] = useState(false);

  const roleCounts = useMemo(
    () => ({
      ADMIN: users.filter((item) => item.role === "ADMIN").length,
      WAREHOUSE: users.filter((item) => item.role === "WAREHOUSE").length,
      SALES: users.filter((item) => item.role === "SALES").length,
    }),
    [users],
  );

  if (!allowed) {
    return (
      <div className="page">
        <PageHeader
          title="Tim & akses"
          description="Halaman ini hanya dapat dibuka oleh Admin / Owner."
        />
        <div className="panel restricted-panel">
          <span className="restricted-mark" aria-hidden="true">
            <Icon name="lock" size={20} />
          </span>
          <h2>Akses terbatas</h2>
          <p>
            Peran {ROLE_SHORT[user?.role ?? "SALES"]} tidak memiliki izin untuk
            melihat daftar pengguna dan mengubah peran. Hubungi Admin / Owner
            bila akses perlu diperluas.
          </p>
        </div>
      </div>
    );
  }

  const openInvite = () => {
    setInviteName("");
    setInviteEmail("");
    setInviteRole("WAREHOUSE");
    setInviteError("");
    setEmailError("");
    setInviteOpen(true);
  };

  const openManage = (target: User) => {
    setManaged(target);
    setManagedRole(target.role);
    setManagedActive(target.active);
    setManageError("");
  };

  const invite = async () => {
    if (!inviteName.trim()) {
      setInviteError("Nama pengguna wajib diisi.");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(inviteEmail.trim())) {
      setEmailError("Masukkan alamat email yang valid.");
      return;
    }
    setInviteBusy(true);
    const result = await createUser({
      name: inviteName,
      email: inviteEmail,
      role: inviteRole,
    });
    setInviteBusy(false);
    if (!result.ok) {
      setEmailError(result.message);
      return;
    }
    notify("Pengguna ditambahkan ke ruang kerja.");
    setInviteOpen(false);
  };

  const saveManaged = async () => {
    if (!managed) return;
    setManageBusy(true);
    if (managedRole !== managed.role) {
      const roleResult = await updateUserRole(managed.id, managedRole);
      if (!roleResult.ok) {
        setManageBusy(false);
        setManageError(roleResult.message);
        return;
      }
    }
    if (managedActive !== managed.active) {
      const result = await toggleUserActive(managed.id, managedActive);
      if (!result.ok) {
        setManageBusy(false);
        setManageError(result.message);
        return;
      }
    }
    setManageBusy(false);
    notify("Akses pengguna sudah diperbarui.");
    setManaged(null);
  };

  return (
    <div className="page">
      <PageHeader
        title="Tim & akses"
        description={
          <>
            {users.length} akun di Gudang Cikini. Peran menentukan apa yang
            dapat dilihat dan diubah oleh setiap orang.
          </>
        }
        actions={
          <Button variant="primary" icon="plus" onClick={openInvite}>
            Undang pengguna
          </Button>
        }
      />

      <section className="kpi-row kpi-row-3" aria-label="Komposisi akses">
        <div className="kpi-cell">
          <span className="kpi-label">Admin / Owner</span>
          <strong className="kpi-value num">{roleCounts.ADMIN}</strong>
          <span className="kpi-note">akses penuh</span>
        </div>
        <div className="kpi-cell">
          <span className="kpi-label">Staff Gudang</span>
          <strong className="kpi-value num">{roleCounts.WAREHOUSE}</strong>
          <span className="kpi-note">master data &amp; stok</span>
        </div>
        <div className="kpi-cell">
          <span className="kpi-label">Staff Sales</span>
          <strong className="kpi-value num">{roleCounts.SALES}</strong>
          <span className="kpi-note">stok &amp; invoice</span>
        </div>
      </section>

      <section className="panel team-panel">
        <div className="panel-head">
          <div>
            <h2>Anggota ruang kerja</h2>
            <p>Nonaktifkan akses tanpa menghapus jejak aktivitas.</p>
          </div>
        </div>

        <div className="team-table-wrap">
          <table className="team-table">
            <thead>
              <tr>
                <th>Pengguna</th>
                <th>Peran</th>
                <th>Status</th>
                <th>Aktivitas terakhir</th>
                <th aria-label="Aksi" />
              </tr>
            </thead>
            <tbody>
              {users.map((member) => (
                <tr key={member.id}>
                  <td>
                    <div className="team-person">
                      <Avatar user={member} size={32} />
                      <div>
                        <strong>{member.name}</strong>
                        <span>{member.email}</span>
                      </div>
                    </div>
                  </td>
                  <td>
                    <span className="role-badge">{ROLE_LABEL[member.role]}</span>
                  </td>
                  <td>
                    <span
                      className={`account-status ${member.active ? "is-active" : "is-inactive"}`}
                    >
                      <span aria-hidden="true" />
                      {member.active ? "Aktif" : "Nonaktif"}
                    </span>
                  </td>
                  <td className="team-last-active">
                    {member.active
                      ? formatActivityTime(member.lastActive)
                      : "—"}
                  </td>
                  <td className="cell-action">
                    <button
                      type="button"
                      className="row-action"
                      onClick={() => openManage(member)}
                    >
                      Kelola
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="panel roles-panel">
        <div className="panel-head">
          <div>
            <h2>Peran &amp; izin</h2>
            <p>Izin master data, mutasi stok, dan ringkasan yang berlaku saat ini.</p>
          </div>
        </div>
        <div className="roles-grid">
          {(["ADMIN", "WAREHOUSE", "SALES"] as Role[]).map((role) => (
            <div className="role-column" key={role}>
              <div className="role-column-head">
                <strong>{ROLE_LABEL[role]}</strong>
                <span>{roleAccess[role].scope}</span>
              </div>
              <ul>
                {roleAccess[role].permissions.map((permission) => (
                  <li key={permission}>
                    <Icon name="check" size={13} />
                    <span>{permission}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>

      <Sheet
        open={inviteOpen}
        title="Undang pengguna"
        description="Pengguna baru langsung aktif setelah ditambahkan."
        onClose={() => setInviteOpen(false)}
        width="dialog"
        footer={
          <div className="sheet-actions sheet-actions-end">
            <Button variant="ghost" onClick={() => setInviteOpen(false)}>
              Batal
            </Button>
            <Button variant="primary" onClick={invite} disabled={inviteBusy}>
              {inviteBusy ? "Menambahkan…" : "Tambahkan pengguna"}
            </Button>
          </div>
        }
      >
        <div className="form-stack">
          <Field label="Nama lengkap" htmlFor="invite-name" error={inviteError}>
            <input
              id="invite-name"
              value={inviteName}
              onChange={(event) => {
                setInviteName(event.target.value);
                setInviteError("");
              }}
              placeholder="Contoh: Nadia Putri"
              aria-invalid={Boolean(inviteError)}
            />
          </Field>
          <Field label="Email" htmlFor="invite-email" error={emailError}>
            <input
              id="invite-email"
              type="email"
              value={inviteEmail}
              onChange={(event) => {
                setInviteEmail(event.target.value);
                setEmailError("");
              }}
              placeholder="nama@stokku.id"
              aria-invalid={Boolean(emailError)}
            />
          </Field>
          <Field
            label="Peran"
            htmlFor="invite-role"
            hint="Peran dapat diubah kapan saja oleh Admin."
          >
            <select
              id="invite-role"
              value={inviteRole}
              onChange={(event) => setInviteRole(event.target.value as Role)}
            >
              <option value="ADMIN">Admin / Owner</option>
              <option value="WAREHOUSE">Staff Gudang</option>
              <option value="SALES">Staff Sales</option>
            </select>
          </Field>
          <p className="form-note">
            Untuk demo, pengguna baru dapat masuk dengan kata sandi{" "}
            <span className="mono">stokku2026</span>. Integrasi undangan email
            disiapkan bersama backend JWT.
          </p>
        </div>
      </Sheet>

      <Sheet
        open={Boolean(managed)}
        title="Kelola akses"
        description={managed ? `${managed.name} · ${managed.email}` : undefined}
        onClose={() => setManaged(null)}
        width="dialog"
        footer={
          <div className="sheet-actions sheet-actions-end">
            <Button variant="ghost" onClick={() => setManaged(null)}>
              Batal
            </Button>
            <Button variant="primary" onClick={saveManaged} disabled={manageBusy}>
              {manageBusy ? "Menyimpan…" : "Simpan perubahan"}
            </Button>
          </div>
        }
      >
        {managed ? (
          <div className="form-stack">
            <div className="managed-person">
              <Avatar user={managed} size={40} />
              <div>
                <strong>{managed.name}</strong>
                <span>{ROLE_LABEL[managed.role]}</span>
              </div>
            </div>
            <Field label="Peran" htmlFor="managed-role">
              <select
                id="managed-role"
                value={managedRole}
                onChange={(event) =>
                  setManagedRole(event.target.value as Role)
                }
              >
                <option value="ADMIN">Admin / Owner</option>
                <option value="WAREHOUSE">Staff Gudang</option>
                <option value="SALES">Staff Sales</option>
              </select>
            </Field>
            <div className="switch-row">
              <div>
                <strong>Akun aktif</strong>
                <span>
                  {managed.id === user?.id
                    ? "Akun yang sedang dipakai tidak dapat dinonaktifkan."
                    : "Saat nonaktif, pengguna tidak bisa masuk ke ruang kerja."}
                </span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={managedActive}
                className={`switch ${managedActive ? "is-on" : ""}`}
                onClick={() =>
                  managed.id !== user?.id &&
                  setManagedActive((current) => !current)
                }
                disabled={managed.id === user?.id}
                aria-label="Status akun aktif"
              >
                <span />
              </button>
            </div>
            {manageError ? (
              <div className="form-message" role="alert">
                <Icon name="alert" size={15} />
                {manageError}
              </div>
            ) : null}
          </div>
        ) : null}
      </Sheet>
    </div>
  );
}
