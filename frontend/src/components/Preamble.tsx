import Disclosure from './Disclosure'
import Law from './Law'

/** The Sentencing Council's preamble, each part a reference panel of its own. */
export default function Preamble() {
  return (
    <>
      <Disclosure title="Equal Treatment">
        <p>
          Guideline users should be aware that the{' '}
          <a
            href="https://www.judiciary.uk/about-the-judiciary/diversity/equal-treatment-bench-book/"
            target="_blank"
            rel="noopener noreferrer"
          >
            Equal Treatment Bench Book
          </a>{' '}
          covers important aspects of fair treatment and disparity of outcomes
          for different groups in the criminal justice system. It provides
          guidance which sentencers are encouraged to take into account wherever
          applicable, to ensure that there is fairness for all involved in court
          proceedings.
        </p>
      </Disclosure>

      <Disclosure title="Applicability">
        <p>
          In accordance with{' '}
          <Law href="https://www.legislation.gov.uk/ukpga/2009/25/section/120">Section 120 of the Coroners and Justice Act 2009</Law>
          , the Sentencing Council issues this definitive guideline. It applies to
          all offenders aged 18 and older, who are sentenced on or after the
          effective date of this guideline, regardless of the date of the
          offence.*
        </p>
        <p>
          <Law href="https://www.legislation.gov.uk/ukpga/2020/17/section/59">Section 59(1) of the Sentencing Code</Law>{' '}
          provides that:
        </p>
        <blockquote>
          <p>“Every court –</p>
          <ul>
            <li>
              must, in sentencing an offender, follow any sentencing guidelines
              which are relevant to the offender’s case, and
            </li>
            <li>
              must, in exercising any other function relating to the sentencing
              of offenders, follow any sentencing guidelines which are relevant
              to the exercise of the function,
            </li>
          </ul>
          <p>
            unless the court is satisfied that it would be contrary to the
            interests of justice to do so.”
          </p>
        </blockquote>
        <p>
          This guideline applies only to offenders aged 18 and older. General
          principles to be considered in the sentencing of children and young
          people are in the Sentencing Council definitive guideline, Sentencing
          children and young people - overarching principles.
        </p>
        <p className="mh-panel__footnote">
          *The maximum sentence that applies to an offence is the maximum that
          applied at the date of the offence.
        </p>
      </Disclosure>

      <Disclosure title="Structure, ranges and starting points">
        <p>
          For the purposes of{' '}
          <Law href="https://www.legislation.gov.uk/ukpga/2020/17/section/60">Section 60 of the Sentencing Code</Law>
          , the guideline specifies offence ranges – the range of sentences
          appropriate for each type of offence. Within each offence, the Council
          has specified a number of categories which reflect varying degrees of
          seriousness. The offence range is split into category ranges –
          sentences appropriate for each level of seriousness. The Council has
          also identified a starting point within each category.
        </p>
        <p>
          Starting points define the position within a category range from which
          to start calculating the provisional sentence. The court should
          consider further features of the offence or the offender that warrant
          adjustment of the sentence within the range, including the aggravating
          and mitigating factors set out at step two. Starting points and ranges
          apply to all offenders, whether they have pleaded guilty or been
          convicted after trial. Credit for a guilty plea is taken into
          consideration only at step four in the decision making process, after
          the appropriate sentence has been identified.
        </p>
      </Disclosure>
    </>
  )
}
