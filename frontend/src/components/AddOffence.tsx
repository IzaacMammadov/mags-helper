import { useState } from 'react'
import OffenceSearch from './OffenceSearch'
import { getOffence, lookupError } from '../api'
import type { Offence } from '../types'

/** The search that adds an offence a prior order was imposed for, looked up and added exactly as
 * the charges are. */
export default function AddOffence({
  id,
  label,
  onAdd,
  autoFocus = false,
}: {
  id: string
  label: string
  onAdd: (offence: Offence) => void
  autoFocus?: boolean
}) {
  const [error, setError] = useState<string | null>(null)

  async function add(code: string) {
    setError(null)
    try {
      onAdd(await getOffence(code))
    } catch (e) {
      setError(lookupError(e, code))
    }
  }

  return (
    <fieldset className="mh-cd__form">
      <div aria-live="polite">
        {error && (
          <p className="mh-nsp__error" role="alert">
            <span className="mh-nsp__errorlabel">Error:</span> {error}
          </p>
        )}
      </div>

      <OffenceSearch id={id} label={label} onSelect={add} autoFocus={autoFocus} />
    </fieldset>
  )
}
