export function SectionHeader({ title, description }: { title: string; description?: string }) {
  return (
    <header className="section-header">
      <span className="section-brand">Solo Leveling</span>
      <h1>{title}</h1>
      {description && <p>{description}</p>}
    </header>
  )
}
