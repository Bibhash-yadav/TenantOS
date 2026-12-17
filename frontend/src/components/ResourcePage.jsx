
import { useEffect, useState, useCallback } from 'react';
import api, { errMsg } from '../api';
import {
  Page,
  Modal,
  Table,
  Field,
  useToast,
  useConfirm,
  toInputDate
} from './ui.jsx';
import Icon from './Icon.jsx';

/**
 * Config-driven CRUD page.
 *
 * Supported field types:
 * text | textarea | number | date | datetime-local
 * checkbox | select | ref
 */

export default function ResourcePage({
  title,
  endpoint,
  columns,
  fields,
  canWrite = true,
  canDelete = true,
  searchable = true,
  extraActions,
  defaults = {},
  filters
}) {
  const toast = useToast();
  const confirm = useConfirm();

  const [rows, setRows] = useState(null);
  const [search, setSearch] = useState('');
  const [filterVals, setFilterVals] = useState({});
  const [editing, setEditing] = useState(null);
  const [refs, setRefs] = useState({});
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      const { data } = await api.get(endpoint, {
        params: {
          limit: 200,
          search: search || undefined,
          ...filterVals
        }
      });

      setRows(data.data || data);
    } catch (e) {
      toast(errMsg(e), 'err');
      setRows([]);
    }
  }, [endpoint, search, filterVals]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    fields
      .filter((f) => f.type === 'ref')
      .forEach(async (f) => {
        try {
          const { data } = await api.get(f.ref.endpoint, {
            params: { limit: 500 }
          });

          setRefs((r) => ({
            ...r,
            [f.name]: data.data || data
          }));
        } catch {}
      });
  }, []);

  const open = (row) => {
    setEditing(
      row
        ? {
            ...row,
            ...Object.fromEntries(
              fields.map((f) => [
                f.name,
                f.type === 'ref'
                  ? row[f.name]?._id || row[f.name] || ''
                  : f.type?.startsWith('date')
                    ? toInputDate(row[f.name])
                    : row[f.name]
              ])
            )
          }
        : { ...defaults }
    );
  };

  const save = async (e) => {
    e.preventDefault();

    if (saving) return;

    const body = Object.fromEntries(
      fields.map((f) => [f.name, editing[f.name]])
    );

    setSaving(true);

    try {
      if (editing._id) {
        await api.put(`${endpoint}/${editing._id}`, body);
      } else {
        await api.post(endpoint, body);
      }

      toast('Saved');
      setEditing(null);
      await load();
    } catch (er) {
      toast(errMsg(er), 'err');
    } finally {
      setSaving(false);
    }
  };

  const del = async (row) => {
    if (
      !(await confirm({
        title: 'Delete record?',
        message: 'This cannot be undone.',
        danger: true,
        confirmText: 'Delete'
      }))
    ) return;

    try {
      await api.delete(`${endpoint}/${row._id}`);
      toast('Deleted');
      load();
    } catch (e) {
      toast(errMsg(e), 'err');
    }
  };

  const cols = [...columns];

  if (canWrite) {
    cols.push({
      label: 'Actions',
      render: (r) => (
        <div className="resource-row-actions">
          <button
            type="button"
            className="resource-action edit"
            onClick={() => open(r)}
            title="Edit record"
          >
            <Icon name="pencil" size={14} />
            <span>Edit</span>
          </button>

          {canDelete && (
            <button
              type="button"
              className="resource-action delete"
              onClick={() => del(r)}
              title="Delete record"
            >
              <Icon name="trash-2" size={14} />
              <span>Delete</span>
            </button>
          )}

          {extraActions?.(r, load)}
        </div>
      )
    });
  }

  return (
    <Page
      title={title}
      actions={
        <div className="resource-toolbar">
          {searchable && (
            <div className="resource-search">
              <Icon name="search" size={16} />

              <input
                className="input"
                placeholder={`Search ${title.toLowerCase()}...`}
                aria-label="Search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />

              {search && (
                <button
                  type="button"
                  className="resource-clear"
                  onClick={() => setSearch('')}
                  aria-label="Clear search"
                >
                  <Icon name="x" size={14} />
                </button>
              )}
            </div>
          )}

          {filters?.map((f) => (
            <div className="resource-filter" key={f.name}>
              <Icon name="list-filter" size={14} />

              <select
                className="input"
                aria-label={f.label}
                value={filterVals[f.name] || ''}
                onChange={(e) =>
                  setFilterVals({
                    ...filterVals,
                    [f.name]: e.target.value
                  })
                }
              >
                <option value="">{f.label}</option>

                {f.options.map((o) => (
                  <option key={o} value={o}>
                    {o}
                  </option>
                ))}
              </select>
            </div>
          ))}

          {canWrite && (
            <button
              type="button"
              className="btn-primary resource-add-btn"
              onClick={() => open(null)}
            >
              <Icon name="plus" size={16} />
              <span>Add {title}</span>
            </button>
          )}
        </div>
      }
    >
      <div className="resource-content">
        <div className="resource-table-card">
          <div className="resource-table-heading">
            <div>
              <div className="resource-heading-title">
                <span className="resource-heading-icon">
                  <Icon name="database" size={17} />
                </span>
                <h3>{title} Overview</h3>
              </div>

              <p>Manage and maintain your {title.toLowerCase()} records.</p>
            </div>

            <div className="resource-count">
              <span className="resource-count-dot" />
              {rows === null ? 'Loading...' : `${rows.length} Records`}
            </div>
          </div>

          <Table columns={cols} rows={rows} />
        </div>
      </div>

      {editing && (
        <Modal
          title={editing._id ? `Edit ${title}` : `Add ${title}`}
          onClose={() => !saving && setEditing(null)}
        >
          <form onSubmit={save} className="resource-form">
            <div className="resource-form-intro">
              <div className="resource-form-icon">
                <Icon
                  name={editing._id ? 'pencil' : 'plus-circle'}
                  size={21}
                />
              </div>

              <div>
                <h3>{editing._id ? 'Update information' : 'Create new record'}</h3>
                <p>
                  {editing._id
                    ? 'Make changes to the selected record.'
                    : 'Enter the details below to create a new record.'}
                </p>
              </div>
            </div>

            <div className="resource-form-fields">
              {fields.map((f) => (
                <Field key={f.name} label={f.label || f.name}>
                  {f.type === 'textarea' ? (
                    <textarea
                      className="input resource-textarea"
                      rows={3}
                      required={f.required}
                      value={editing[f.name] || ''}
                      onChange={(e) =>
                        setEditing({
                          ...editing,
                          [f.name]: e.target.value
                        })
                      }
                    />
                  ) : f.type === 'checkbox' ? (
                    <label className="resource-checkbox">
                      <input
                        type="checkbox"
                        checked={!!editing[f.name]}
                        onChange={(e) =>
                          setEditing({
                            ...editing,
                            [f.name]: e.target.checked
                          })
                        }
                      />
                      <span className="resource-checkbox-box">
                        <Icon name="check" size={13} />
                      </span>
                      <span className="resource-checkbox-label">
                        {f.label || f.name}
                      </span>
                    </label>
                  ) : f.type === 'select' ? (
                    <select
                      className="input"
                      required={f.required}
                      value={editing[f.name] ?? ''}
                      onChange={(e) =>
                        setEditing({
                          ...editing,
                          [f.name]: e.target.value
                        })
                      }
                    >
                      <option value="">Select an option</option>

                      {f.options.map((o) => (
                        <option
                          key={o.value ?? o}
                          value={o.value ?? o}
                        >
                          {o.label ?? o}
                        </option>
                      ))}
                    </select>
                  ) : f.type === 'ref' ? (
                    <select
                      className="input"
                      required={f.required}
                      value={editing[f.name] ?? ''}
                      onChange={(e) =>
                        setEditing({
                          ...editing,
                          [f.name]: e.target.value
                        })
                      }
                    >
                      <option value="">Select a reference</option>

                      {(refs[f.name] || []).map((o) => (
                        <option key={o._id} value={o._id}>
                          {o[f.ref.label || 'name']}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      className="input"
                      type={f.type || 'text'}
                      required={f.required}
                      value={editing[f.name] ?? ''}
                      onChange={(e) =>
                        setEditing({
                          ...editing,
                          [f.name]:
                            f.type === 'number'
                              ? Number(e.target.value)
                              : e.target.value
                        })
                      }
                    />
                  )}
                </Field>
              ))}
            </div>

            <div className="resource-form-footer">
              <button
                type="button"
                className="btn-ghost"
                disabled={saving}
                onClick={() => setEditing(null)}
              >
                Cancel
              </button>

              <button
                type="submit"
                className="btn-primary resource-save-btn"
                disabled={saving}
              >
                {saving ? (
                  <>
                    <Icon name="loader-circle" size={16} />
                    Saving...
                  </>
                ) : (
                  <>
                    <Icon name="check" size={16} />
                    {editing._id ? 'Save Changes' : 'Create Record'}
                  </>
                )}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </Page>
  );
}
