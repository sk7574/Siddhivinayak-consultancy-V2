import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {
  AlertCircle,
  Pencil,
  Phone,
  Plus,
  Search,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  DATA_UPDATED_EVENT,
  addContact,
  deleteContact,
  getAllContacts,
  updateContact,
} from '../../db/storage';
import {useBackNavigationLayer} from '../../hooks/useBackNavigationLayer';
import {
  filterContactsByQuery,
  validateContactFormInput,
  type ContactRecord,
} from '../../utils/contactLogic';
import {showErrorToast, showSuccessToast} from '../../utils/toast';

export const ContactsPage: React.FC = () => {
  const [contacts, setContacts] = useState<ContactRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  // Add / Edit modal state
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingContact, setEditingContact] = useState<ContactRecord | null>(null);
  const [formName, setFormName] = useState('');
  const [formMobile, setFormMobile] = useState('');
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  // Delete confirmation modal state
  const [deleteTarget, setDeleteTarget] = useState<ContactRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadContacts = useCallback(async () => {
    try {
      const items = await getAllContacts();
      setContacts(items);
      setLoadError(false);
    } catch {
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadContacts();

    const handleUpdated = () => {
      void loadContacts();
    };
    window.addEventListener(DATA_UPDATED_EVENT, handleUpdated);
    return () => {
      window.removeEventListener(DATA_UPDATED_EVENT, handleUpdated);
    };
  }, [loadContacts]);

  const closeFormModal = useCallback(() => {
    if (saving) return;
    setIsFormOpen(false);
    setEditingContact(null);
    setFormName('');
    setFormMobile('');
    setFormError('');
  }, [saving]);

  useBackNavigationLayer(isFormOpen, closeFormModal);
  useBackNavigationLayer(deleteTarget !== null, () => {
    if (!deleting) setDeleteTarget(null);
  });

  const filteredContacts = useMemo(
    () => filterContactsByQuery(contacts, searchQuery),
    [contacts, searchQuery]
  );

  const openAddModal = () => {
    setEditingContact(null);
    setFormName('');
    setFormMobile('');
    setFormError('');
    setIsFormOpen(true);
  };

  const openEditModal = (contact: ContactRecord) => {
    setEditingContact(contact);
    setFormName(contact.name);
    setFormMobile(contact.mobile);
    setFormError('');
    setIsFormOpen(true);
  };

  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;

    setFormError('');
    const latestContacts = await getAllContacts().catch(() => contacts);
    const validation = validateContactFormInput(
      {name: formName, mobile: formMobile},
      latestContacts,
      editingContact?.id
    );

    if (!validation.ok) {
      setFormError(validation.error);
      return;
    }

    setSaving(true);
    try {
      if (editingContact) {
        await updateContact(editingContact, {
          name: validation.name,
          mobile: validation.mobile,
        });
        showSuccessToast(`Updated ${validation.name}`);
      } else {
        await addContact({
          name: validation.name,
          mobile: validation.mobile,
        });
        showSuccessToast(`Added ${validation.name}`);
      }
      await loadContacts();
      setIsFormOpen(false);
      setEditingContact(null);
      setFormName('');
      setFormMobile('');
      setFormError('');
    } catch (err) {
      const msg =
        err instanceof Error && err.message
          ? err.message
          : 'Could not save contact. Please try again.';
      setFormError(msg);
      showErrorToast(msg);
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    try {
      const targetName = deleteTarget.name;
      await deleteContact(deleteTarget.id);
      setDeleteTarget(null);
      await loadContacts();
      showSuccessToast(`Deleted ${targetName}`);
    } catch {
      showErrorToast('Could not delete contact. Please try again.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div data-testid="contacts-page" className="px-4 space-y-4">
      {/* Top Search & Add Controls */}
      <section className="rounded-2xl border border-[#E8D5A3] bg-[#FFFFFF] p-4 sm:p-5 shadow-sm">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5C0A1E]/60"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search name or mobile number"
              aria-label="Search farmer contacts by name or mobile number"
              data-testid="contacts-search-input"
              className="min-h-[46px] w-full rounded-xl border border-[#E8D5A3] bg-[#FFF8EC]/60 pl-10 pr-10 py-2.5 text-sm text-[#2B2118] placeholder:text-[#2B2118]/45 focus:border-[#5C0A1E] focus:bg-[#FFFFFF] focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                data-testid="contacts-search-clear"
                className="absolute right-2.5 top-1/2 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-[#5C0A1E]/70 hover:bg-[#5C0A1E]/10 hover:text-[#5C0A1E]"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={openAddModal}
            data-testid="contacts-add-button"
            className="inline-flex min-h-[46px] shrink-0 items-center justify-center gap-2 rounded-xl bg-[#0B3D2E] px-5 py-2.5 text-sm font-semibold text-[#FFF8EC] shadow-sm transition-colors hover:bg-[#0B3D2E]/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C9A227] whitespace-nowrap"
          >
            <Plus className="h-4 w-4 shrink-0" />
            <span>Add Contact</span>
          </button>
        </div>

        <p
          data-testid="contacts-count-summary"
          className="mt-3 text-xs font-medium text-[#2B2118]/75"
        >
          {searchQuery.trim()
            ? `Showing ${filteredContacts.length} of ${contacts.length} ${contacts.length === 1 ? 'contact' : 'contacts'}`
            : `Total saved contacts: ${contacts.length}`}
        </p>
      </section>

      {loadError && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-[#5C0A1E]/30 bg-[#FFFFFF] px-4 py-3 text-sm font-medium text-[#5C0A1E]"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>Unable to load saved farmer contacts from device storage.</span>
        </div>
      )}

      {/* Contacts List or Empty State */}
      {loading ? (
        <div className="rounded-2xl border border-[#E8D5A3] bg-[#FFFFFF] p-8 text-center text-sm text-[#2B2118]/70">
          Loading farmer contacts...
        </div>
      ) : contacts.length === 0 ? (
        <section
          data-testid="contacts-empty-state"
          className="rounded-2xl border border-[#E8D5A3] bg-[#FFFFFF] p-8 text-center shadow-sm"
        >
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FFF8EC] border border-[#E8D5A3] text-[#5C0A1E]">
            <Users className="h-6 w-6" />
          </div>
          <h2 className="mt-3 font-display text-lg font-bold text-[#5C0A1E]">
            No Farmer Contacts Saved Yet
          </h2>
          <p className="mx-auto mt-1 max-w-md text-xs sm:text-sm text-[#2B2118]/75">
            Add a farmer contact manually using the button below, or import contacts from a CSV or Excel file on the Home tab.
          </p>
          <button
            type="button"
            onClick={openAddModal}
            data-testid="contacts-empty-add-button"
            className="mt-4 inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#0B3D2E] px-5 py-2.5 text-sm font-semibold text-[#FFF8EC] shadow-sm transition-colors hover:bg-[#0B3D2E]/90"
          >
            <UserPlus className="h-4 w-4" />
            <span>Add First Contact</span>
          </button>
        </section>
      ) : filteredContacts.length === 0 ? (
        <section
          data-testid="contacts-no-match-state"
          className="rounded-2xl border border-[#E8D5A3] bg-[#FFFFFF] p-8 text-center shadow-sm"
        >
          <p className="text-sm font-semibold text-[#5C0A1E]">
            No contacts match &ldquo;{searchQuery.trim()}&rdquo;.
          </p>
          <button
            type="button"
            onClick={() => setSearchQuery('')}
            className="mt-3 inline-flex min-h-[40px] items-center justify-center rounded-xl border border-[#E8D5A3] bg-[#FFF8EC] px-4 py-2 text-xs font-semibold text-[#2B2118] hover:border-[#5C0A1E]/40"
          >
            Clear Search
          </button>
        </section>
      ) : (
        <section aria-label="Farmer contacts list" className="rounded-2xl border border-[#E8D5A3] bg-[#FFFFFF] shadow-sm overflow-hidden">
          <ul data-testid="contacts-list" className="divide-y divide-[#E8D5A3]/70">
            {filteredContacts.map((contact) => (
              <li
                key={contact.id}
                data-testid="contact-list-item"
                className="flex items-center justify-between gap-3 px-4 py-3.5 sm:px-5"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate font-display text-base font-bold text-[#2B2118]">
                    {contact.name}
                  </p>
                  <p className="mt-0.5 flex items-center gap-1.5 text-sm font-semibold tabular-nums text-[#0B3D2E]">
                    <Phone className="h-3.5 w-3.5 shrink-0 text-[#5C0A1E]/75" aria-hidden="true" />
                    <span>{contact.mobile}</span>
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    onClick={() => openEditModal(contact)}
                    aria-label={`Edit ${contact.name}`}
                    data-testid={`contact-edit-${contact.id}`}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#E8D5A3] bg-[#FFF8EC] px-3 py-2 text-xs font-semibold text-[#0B3D2E] transition-colors hover:border-[#0B3D2E] hover:bg-[#0B3D2E] hover:text-[#FFF8EC]"
                  >
                    <Pencil className="h-3.5 w-3.5 shrink-0" />
                    <span>Edit</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setDeleteTarget(contact)}
                    aria-label={`Delete ${contact.name}`}
                    data-testid={`contact-delete-${contact.id}`}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#5C0A1E]/25 bg-[#FFF8EC] px-3 py-2 text-xs font-semibold text-[#5C0A1E] transition-colors hover:bg-[#5C0A1E] hover:text-[#FFF8EC]"
                  >
                    <Trash2 className="h-3.5 w-3.5 shrink-0" />
                    <span>Delete</span>
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Add / Edit Contact Modal */}
      {isFormOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#2B2118]/55 p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="contact-form-dialog-title"
            data-testid="contact-form-modal"
            className="w-full max-w-md rounded-2xl border-2 border-[#C9A227] bg-[#FFFFFF] p-5 sm:p-6 shadow-xl"
          >
            <div className="flex items-center justify-between gap-2">
              <h2
                id="contact-form-dialog-title"
                className="font-display text-xl font-bold text-[#5C0A1E]"
              >
                {editingContact ? 'Edit Farmer Contact' : 'Add Farmer Contact'}
              </h2>
              <button
                type="button"
                onClick={closeFormModal}
                disabled={saving}
                aria-label="Close dialog"
                className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[#E8D5A3] text-[#2B2118] hover:bg-[#FFF8EC]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={(e) => void handleSubmitForm(e)} className="mt-4 space-y-4">
              {formError && (
                <div
                  role="alert"
                  data-testid="contact-form-error"
                  className="flex items-start gap-2 rounded-xl border border-[#5C0A1E]/25 bg-[#5C0A1E]/10 px-3.5 py-2.5 text-xs sm:text-sm font-medium text-[#5C0A1E]"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              <div>
                <label
                  htmlFor="contact-form-name"
                  className="block text-xs font-bold uppercase tracking-wide text-[#5C0A1E]"
                >
                  Farmer Name
                </label>
                <input
                  id="contact-form-name"
                  data-testid="contact-form-name"
                  type="text"
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder="Enter farmer full name"
                  disabled={saving}
                  autoFocus
                  className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[#E8D5A3] bg-[#FFF8EC]/50 px-3.5 py-2 text-sm text-[#2B2118] placeholder:text-[#2B2118]/40 focus:border-[#5C0A1E] focus:bg-[#FFFFFF] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="contact-form-mobile"
                  className="block text-xs font-bold uppercase tracking-wide text-[#5C0A1E]"
                >
                  Mobile Number
                </label>
                <input
                  id="contact-form-mobile"
                  data-testid="contact-form-mobile"
                  type="tel"
                  inputMode="tel"
                  value={formMobile}
                  onChange={(e) => setFormMobile(e.target.value)}
                  placeholder="e.g. 9876543210 or +91 98765 43210"
                  disabled={saving}
                  className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[#E8D5A3] bg-[#FFF8EC]/50 px-3.5 py-2 text-sm text-[#2B2118] placeholder:text-[#2B2118]/40 focus:border-[#5C0A1E] focus:bg-[#FFFFFF] focus:outline-none"
                />
                <p className="mt-1 text-[11px] text-[#2B2118]/65">
                  Must be a valid 10-digit Indian mobile number (+91, 0, and spaces are cleaned automatically).
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={closeFormModal}
                  disabled={saving}
                  data-testid="contact-form-cancel"
                  className="inline-flex min-h-[44px] flex-1 sm:flex-none items-center justify-center rounded-xl border border-[#E8D5A3] bg-[#FFFFFF] px-4 py-2 text-sm font-semibold text-[#2B2118] hover:border-[#5C0A1E]/40"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  data-testid="contact-form-submit"
                  className="inline-flex min-h-[44px] flex-1 sm:flex-none items-center justify-center rounded-xl bg-[#0B3D2E] px-5 py-2 text-sm font-semibold text-[#FFF8EC] shadow-sm transition-colors hover:bg-[#0B3D2E]/90 disabled:opacity-50"
                >
                  {saving
                    ? 'Saving...'
                    : editingContact
                      ? 'Save Changes'
                      : 'Save Contact'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#2B2118]/55 p-4">
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="contact-delete-dialog-title"
            data-testid="contact-delete-modal"
            className="w-full max-w-sm rounded-2xl border-2 border-[#C9A227] bg-[#FFFFFF] p-5 shadow-xl"
          >
            <h2
              id="contact-delete-dialog-title"
              className="font-display text-lg font-bold text-[#5C0A1E]"
            >
              Delete farmer contact?
            </h2>
            <p className="mt-1.5 text-xs sm:text-sm text-[#2B2118]/80">
              Remove <span className="font-bold text-[#2B2118]">{deleteTarget.name}</span> ({deleteTarget.mobile}) from your saved contacts? This action cannot be undone.
            </p>
            <div className="mt-4 flex flex-wrap items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                disabled={deleting}
                data-testid="contact-delete-cancel"
                className="inline-flex min-h-[42px] flex-1 sm:flex-none items-center justify-center rounded-xl border border-[#E8D5A3] bg-[#FFFFFF] px-4 py-2 text-sm font-semibold text-[#2B2118] hover:border-[#5C0A1E]/40"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmDelete()}
                disabled={deleting}
                data-testid="contact-delete-confirm"
                className="inline-flex min-h-[42px] flex-1 sm:flex-none items-center justify-center rounded-xl bg-[#5C0A1E] px-4 py-2 text-sm font-semibold text-[#FFF8EC] hover:bg-[#5C0A1E]/90 disabled:opacity-50"
              >
                {deleting ? 'Deleting...' : 'Delete Contact'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
