import { CopyrightInFull } from '../components/Copyright'
import { CODE } from '../site'

const EMAIL = 'izaac.mammadov.jp@ejudiciary.net'

/** What the site is, who made it and how to reach them. */
export default function AboutTab({ onSentencing }: { onSentencing: () => void }) {
  return (
    <>
      <h1 className="mh-h1">About MagsHelper</h1>
      <div className="mh-step__panel mh-about">
        <p>
          MagsHelper is an unofficial tool to assist judicial office holders, legal advisers and advocates in the
          Magistrates’ Court in England and Wales.
        </p>
        <p>
          Currently the only tool is for{' '}
          <button type="button" className="mh-about__link" onClick={onSentencing}>
            Adults Criminal Sentencing
          </button>{' '}
          (when guilt has been pleaded, indicated or adjudicated on all outstanding charges). More tools will be added in
          the future.
        </p>
        <p>
          Absolutely nothing entered on the tools leaves your device, and everything is only saved locally in your
          browser.
        </p>
        <p>
          This website was created by Izaac Mammadov JP. All feedback (positive and negative) is very welcome by emailing{' '}
          <a href={`mailto:${EMAIL}`}>{EMAIL}</a>. The more tech-savvy are welcome to create Issues or Pull Requests on
          GitHub{' '}
          <a href={CODE} target="_blank" rel="noopener noreferrer">
            here
          </a>
          .
        </p>
      </div>
      <CopyrightInFull />
    </>
  )
}
