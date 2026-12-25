/** A link to Sentencing Council guidance, opened beside the tool so the bench does
 * not lose its place. Every pointer to a guideline goes through this, so they all
 * read alike and are told apart from the citations of statute, which carry the
 * scales. */
export default function Guide({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <a className="mh-guide" href={href} target="_blank" rel="noopener noreferrer">
      {children}
    </a>
  )
}
