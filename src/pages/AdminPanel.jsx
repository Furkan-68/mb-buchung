import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useOutletContext } from 'react-router-dom'
import { supabase } from '../api/supabaseClient.js'
import { useResources } from '../lib/bookingApi.js'

export default function AdminPanel() {
  const { profile } = useOutletContext()
  const queryClient = useQueryClient()
  const resources = useResources(true)
  const [newName, setNewName] = useState('')
  const [editingId, setEditingId] = useState(null)
  const [editingName, setEditingName] = useState('')
  const [resourceFeedback, setResourceFeedback] = useState('')
  const [memberFeedback, setMemberFeedback] = useState('')

  const members = useQuery({
    queryKey: ['admin-profiles'],
    enabled: Boolean(supabase && profile?.role === 'admin'),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('profiles')
        .select('id, email, full_name, role, mb_calendar_access, created_at')
        .order('created_at', { ascending: true })
      if (error) throw error
      return data ?? []
    },
  })

  const createResource = useMutation({
    mutationFn: async (name) => {
      const trimmed = name.trim()
      if (!trimmed) throw new Error('Bitte einen Ressourcennamen angeben.')
      const { error } = await supabase.from('resources').insert({ name: trimmed })
      if (error) throw error
    },
    onSuccess: () => {
      setNewName('')
      setResourceFeedback('Ressource wurde hinzugefügt.')
      void queryClient.invalidateQueries({ queryKey: ['resources'] })
    },
    onError: (error) => {
      setResourceFeedback(error?.message || 'Ressource konnte nicht angelegt werden.')
    },
  })

  const renameResource = useMutation({
    mutationFn: async ({ id, name }) => {
      const trimmed = name.trim()
      if (!trimmed) throw new Error('Bitte einen Ressourcennamen angeben.')
      const { error } = await supabase.from('resources').update({ name: trimmed }).eq('id', id)
      if (error) throw error
    },
    onSuccess: () => {
      setEditingId(null)
      setEditingName('')
      setResourceFeedback('Ressource wurde umbenannt.')
      void queryClient.invalidateQueries({ queryKey: ['resources'] })
    },
    onError: (error) => {
      setResourceFeedback(error?.message || 'Ressource konnte nicht umbenannt werden.')
    },
  })

  const deleteResource = useMutation({
    mutationFn: async (id) => {
      const { error } = await supabase.from('resources').delete().eq('id', id)
      if (error) throw error
    },
    onSuccess: () => {
      setResourceFeedback('Ressource wurde gelöscht.')
      void queryClient.invalidateQueries({ queryKey: ['resources'] })
    },
    onError: (error) => {
      setResourceFeedback(error?.message || 'Ressource konnte nicht gelöscht werden.')
    },
  })

  const updateMember = useMutation({
    mutationFn: async ({ id, patch }) => {
      const { error } = await supabase.from('profiles').update(patch).eq('id', id)
      if (error) throw error
    },
    onSuccess: () => {
      setMemberFeedback('Zugriffsrechte wurden aktualisiert.')
      void queryClient.invalidateQueries({ queryKey: ['admin-profiles'] })
    },
    onError: (error) => {
      setMemberFeedback(error?.message || 'Zugriffsrechte konnten nicht gespeichert werden.')
    },
  })

  if (profile?.role !== 'admin') {
    return (
      <div className="page mb-admin">
        <section className="panel mb-admin__card">
          <h1>Kein Zugriff</h1>
          <p>Diese Seite ist nur für Administratoren zugänglich.</p>
        </section>
      </div>
    )
  }

  return (
    <div className="page mb-admin">
      <header className="mb-admin__header">
        <p className="eyebrow">Administration</p>
        <h1>Verwaltung</h1>
      </header>

      <div className="mb-admin__grid">
        <section className="panel mb-admin__card" aria-labelledby="admin-resources-title">
          <h2 id="admin-resources-title">Ressourcen</h2>
          <p className="muted">Lege Räume oder Geräte an, die im Kalender gebucht werden können.</p>

          <form
            className="mb-admin__add-form"
            onSubmit={(event) => {
              event.preventDefault()
              setResourceFeedback('')
              createResource.mutate(newName)
            }}
          >
            <input
              type="text"
              required
              maxLength={100}
              placeholder="z. B. Großer Saal, Seminarraum …"
              aria-label="Neuer Ressourcenname"
              value={newName}
              onChange={(event) => setNewName(event.target.value)}
              disabled={createResource.isPending}
            />
            <button type="submit" className="button primary" disabled={createResource.isPending || !newName.trim()}>
              {createResource.isPending ? 'Wird angelegt …' : 'Hinzufügen'}
            </button>
          </form>

          {resourceFeedback && (
            <p className={createResource.isError || renameResource.isError || deleteResource.isError ? 'error-text' : 'muted'} role="status">
              {resourceFeedback}
            </p>
          )}

          {resources.isPending && <p className="muted" role="status">Ressourcen werden geladen …</p>}
          {resources.isError && <p className="error-text" role="alert">Ressourcen konnten nicht geladen werden.</p>}
          {resources.isSuccess && !resources.data.length && (
            <p className="muted">Es sind noch keine Ressourcen angelegt.</p>
          )}

          {resources.isSuccess && !!resources.data.length && (
            <ul className="mb-admin__list">
              {resources.data.map((item) => {
                const isEditing = editingId === item.id
                return (
                  <li key={item.id} className="mb-admin__item">
                    {isEditing ? (
                      <form
                        className="mb-admin__inline-form"
                        onSubmit={(event) => {
                          event.preventDefault()
                          setResourceFeedback('')
                          renameResource.mutate({ id: item.id, name: editingName })
                        }}
                      >
                        <input
                          type="text"
                          required
                          maxLength={100}
                          aria-label="Ressourcenname bearbeiten"
                          value={editingName}
                          onChange={(event) => setEditingName(event.target.value)}
                          disabled={renameResource.isPending}
                        />
                        <button type="submit" className="button primary" disabled={renameResource.isPending || !editingName.trim()}>
                          Speichern
                        </button>
                        <button type="button" className="button" onClick={() => setEditingId(null)} disabled={renameResource.isPending}>
                          Abbrechen
                        </button>
                      </form>
                    ) : (
                      <>
                        <span className="mb-admin__item-name">{item.name}</span>
                        <div className="mb-admin__item-actions">
                          <button
                            type="button"
                            className="button"
                            onClick={() => {
                              setEditingId(item.id)
                              setEditingName(item.name)
                              setResourceFeedback('')
                            }}
                          >
                            Umbenennen
                          </button>
                          <button
                            type="button"
                            className="button"
                            disabled={deleteResource.isPending}
                            onClick={() => {
                              if (window.confirm(`Ressource „${item.name}“ wirklich löschen?`)) {
                                setResourceFeedback('')
                                deleteResource.mutate(item.id)
                              }
                            }}
                          >
                            Löschen
                          </button>
                        </div>
                      </>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
        </section>

        <section className="panel mb-admin__card" aria-labelledby="admin-members-title">
          <h2 id="admin-members-title">Mitglieder &amp; Zugriff</h2>
          <p className="muted">
            Schalte registrierte Mitglieder für den Kalender frei oder entziehe ihnen den Zugriff.
          </p>

          {memberFeedback && (
            <p className={updateMember.isError ? 'error-text' : 'muted'} role="status">{memberFeedback}</p>
          )}

          {members.isPending && <p className="muted" role="status">Mitglieder werden geladen …</p>}
          {members.isError && <p className="error-text" role="alert">Mitglieder konnten nicht geladen werden.</p>}

          {members.isSuccess && (
            <ul className="mb-admin__list">
              {members.data.map((member) => {
                const isSelf = member.id === profile.id
                const isAdmin = member.role === 'admin'
                return (
                  <li key={member.id} className="mb-admin__item mb-admin__member">
                    <div className="mb-admin__member-info">
                      <strong>{member.full_name || member.email}</strong>
                      {member.full_name && <span className="muted">{member.email}</span>}
                      <span className="mb-admin__badge">
                        {isAdmin ? 'Admin' : member.mb_calendar_access ? 'Freigeschaltet' : 'Wartet auf Freischaltung'}
                      </span>
                    </div>
                    <div className="mb-admin__item-actions">
                      {!isAdmin && (
                        <button
                          type="button"
                          className={`button${member.mb_calendar_access ? '' : ' primary'}`}
                          disabled={updateMember.isPending}
                          onClick={() => {
                            setMemberFeedback('')
                            updateMember.mutate({ id: member.id, patch: { mb_calendar_access: !member.mb_calendar_access } })
                          }}
                        >
                          {member.mb_calendar_access ? 'Sperren' : 'Freischalten'}
                        </button>
                      )}
                      {!isSelf && (
                        <button
                          type="button"
                          className="button"
                          disabled={updateMember.isPending}
                          onClick={() => {
                            setMemberFeedback('')
                            updateMember.mutate({
                              id: member.id,
                              patch: isAdmin
                                ? { role: 'user', mb_calendar_access: true }
                                : { role: 'admin', mb_calendar_access: true },
                            })
                          }}
                        >
                          {isAdmin ? 'Admin entfernen' : 'Zum Admin'}
                        </button>
                      )}
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </section>
      </div>
    </div>
  )
}
