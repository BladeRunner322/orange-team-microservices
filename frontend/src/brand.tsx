import { Link } from 'react-router'

export function Brand() {
  return (
    <Link className="brand" to="/">
      <span className="brand-mark" aria-hidden="true" />
      <span>Solo <span className="brand-secondary">Leveling</span></span>
    </Link>
  )
}
