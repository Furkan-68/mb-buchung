import { useOutletContext } from 'react-router-dom'

export default function ResourceSelect({ disabled = false, required = false }) {
  const { catalog, resource, resourceState, changeResource } = useOutletContext()
  const options = catalog.data ?? []
  const missing = resourceState === 'unknown'
  return <div className="resource-picker">
    <label className="resource-field">
      <span>Ressource{required && ' *'}</span>
      <select value={resource?.id ?? ''} required={required} disabled={disabled || !options.length}
        onChange={event => changeResource(event.target.value)} aria-invalid={missing || undefined}>
        {!resource && <option value="" disabled>Ressource wählen</option>}
        {options.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
      </select>
    </label>
    {resourceState === 'loading' && <p role="status">Ressourcen werden geladen …</p>}
    {resourceState === 'error' && <div role="alert" className="resource-error">
      <p>Ressourcen konnten nicht geladen werden.</p>
      <button className="button" type="button" disabled={catalog.isFetching} onClick={() => catalog.refetch()}>Erneut versuchen</button>
    </div>}
    {missing && <p role="alert" className="error-text">Diese Ressource ist nicht verfügbar. Bitte wähle eine andere Ressource.</p>}
    {(resourceState === 'empty' || (missing && !options.length)) && <p role="status">Es sind noch keine Ressourcen eingerichtet.</p>}
  </div>
}
