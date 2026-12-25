const COUNCIL = 'https://sentencingcouncil.org.uk/'
const GPL = 'https://www.gnu.org/licenses/gpl-3.0.html'
const CODE = 'https://github.com/IzaacMammadov/mags-helper'
const OFFENCES = 'https://www.gov.uk/guidance/criminal-justice-system-data-standards-forum-guidance'
const LICENCE = 'https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/'

function Out({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer">
      {children}
    </a>
  )
}

const Licence = () => <Out href={LICENCE}>Open Government Licence v3.0</Out>

/** Whose the site is and whose the guidelines are, at the foot of every page. */
export function CopyrightLine() {
  return (
    <footer className="mh-container mh-footer">
      <p>
        © 2026 Izaac Mammadov. Sentencing guidelines and pronouncement wording © Crown copyright, reproduced from the{' '}
        <Out href={COUNCIL}>Sentencing Council</Out> under the <Licence />.
      </p>
    </footer>
  )
}

/** The same in full, with everything else on the site that is somebody else's. */
export function CopyrightInFull() {
  return (
    <section className="mh-step__panel" aria-labelledby="copyright-title">
      <header className="mh-step__head">
        <h2 className="mh-step__title" id="copyright-title">
          Copyright
        </h2>
      </header>
      <div className="mh-about">
        <p>
          © 2026 Izaac Mammadov. The design, text and code of this website are licensed under the{' '}
          <Out href={GPL}>GNU General Public License</Out>, version 3 or any later version. The code is on{' '}
          <Out href={CODE}>GitHub</Out>. This does not cover the following material, which belongs to others.
        </p>
        <ul>
          <li>
            <strong>Sentencing guidelines and pronouncement wording:</strong> reproduced from the{' '}
            <Out href={COUNCIL}>Sentencing Council</Out>’s guidelines and pronouncement builder. © Crown copyright. Contains
            public sector information licensed under the <Licence />.
          </li>
          <li>
            <strong>Legislation:</strong> reproduced from <Out href="https://www.legislation.gov.uk/">legislation.gov.uk</Out>. ©
            Crown copyright. Contains public sector information licensed under the <Licence />.
          </li>
          <li>
            <strong>Offence codes:</strong> reproduced from the Ministry of Justice’s <Out href={OFFENCES}>CJS Offence Index</Out>.
            © Crown copyright. Contains public sector information licensed under the <Licence />.
          </li>
          <li>
            <strong>Postcodes, health bodies and social services areas:</strong> Source: Office for National Statistics licensed
            under the <Licence />. Contains OS data © Crown copyright and database right 2026. Contains Royal Mail data © Royal
            Mail copyright and database right 2026.
          </li>
          <li>
            <strong>Police stations:</strong> some names and addresses ©{' '}
            <Out href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</Out>, licensed under the Open
            Database Licence.
          </li>
        </ul>
      </div>
    </section>
  )
}
