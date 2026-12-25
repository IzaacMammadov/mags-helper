import Law from './Law'
import PickField from './PickField'
import PostcodeField from './PostcodeField'
import { AUTHORITY_PICKS, guardianAuthority, guardianPicked, type GuardianFrom } from '../guardian'
import { authorityForPostcode, bodyForPostcode } from '../postcode'
import Section, { Field, Options, Text, YesNo } from './Section'


import { MENTAL_DISORDERS } from '../guidance'
import type { SafePlace } from '../caseSentence'
import { hasAreas } from '../areas'
import { AREA_PICKS, ELSEWHERE, healthBody, inSentence, wardPicks, type InformationFrom } from '../healthBody'
import { SAFE_PLACES } from '../hospitalRoute'
import { LAW } from '../sentencingLaw'

/** How every box ends which says why the case has to be adjourned: one wording for all of
 * them, but for bail which the law makes conditional. */
const ADJOURN =
  'You should adjourn, and then grant bail with or without conditions, or remand into custody, based on the usual conditions.'
const ADJOURN_CONDITIONAL =
  'You should adjourn, and then grant conditional bail, or remand into custody, based on the usual conditions.'

/** What the Act means by the term, given under each question that uses it. */
const MENTAL_DISORDER = (
  <>
    Under <Law href={LAW.mha1.href}>{LAW.mha1.text}</Law>, a “mental disorder” is any
    disorder or disability of the mind excluding dependence on drugs or alcohol and
    excluding any learning disability unless that disability is associated with
    abnormally aggressive or seriously irresponsible conduct.
  </>
)

/** Whether the Defendant's mental condition bears on the sentence, asked before the
 * sentence is worked out because it bears on every step of it — and, where it does,
 * what that opens to the court beyond the ordinary sentences.
 *
 * The disposals themselves are chosen where the court says what it does today. */
export default function MentalHealthSection({
  value,
  onChange,
  act,
  onAct,
  hospital,
  onHospital,
  guardianship,
  onGuardianship,
  willing,
  onWilling,
  guardianKind,
  onGuardianKind,
  guardianName,
  onGuardianName,
  requestGuardian,
  onRequestGuardian,
  guardianFrom,
  onGuardianFrom,
  doctors,
  onDoctors,
  evidence,
    onEvidence,
  withoutEvidence,
  onWithoutEvidence,
  restriction,
  onRestriction,
  until,
  onUntil,
  without,
  onWithout,
  within,
  onWithin,
  information,
  onInformation,
  informationFrom,
  onInformationFrom,
  reporting,
  impracticable,
  onImpracticable,
  suspicion,
  onSuspicion,
  reportWithin,
  onReportWithin,
  admission,
  hospitalName,
  onHospitalName,
  today,
  onToday,
  safety,
  onSafety,
  safetyName,
  onSafetyName,
  offences,
  eitherWay,
  restrictable,
  imprisonable,
  crownOrder,
}: {
  value: boolean | null
    onChange: (value: boolean) => void
  /** Whether the condition is a "mental disorder" within the meaning of the Mental
   * Health Act 1983. */
  act: boolean | null
    onAct: (value: boolean) => void
  /** Whether a hospital order is the most suitable method of disposing of the case. */
  hospital: boolean | null
    onHospital: (value: boolean) => void
    /** Whether there is evidence from two doctors at all. */
  doctors: boolean | null
  onDoctors: (value: boolean) => void
  /** Whether the court is satisfied of the medical evidence the order needs. */
  evidence: boolean | null
    onEvidence: (value: boolean) => void
  /** What is done where the court is not satisfied of it. */
  withoutEvidence: 'adjourn' | 'continue' | null
  onWithoutEvidence: (value: 'adjourn' | 'continue') => void
  /** Whether a restriction order should be made with the hospital order. */
  restriction: boolean | null
  onRestriction: (value: boolean) => void
  /** Whether a hospital will take the Defendant until the Crown Court disposes of the
   * case. */
  until: boolean | null
  onUntil: (value: boolean) => void
  /** What is done where no hospital will. */
  without: 'adjourn' | 'custody' | null
  onWithout: (value: 'adjourn' | 'custody') => void
  /** Whether a hospital will admit the Defendant within 28 days, for an order made
   * here. */
  within: boolean | null
  onWithin: (value: boolean) => void
  /** Where none will, whether the court asks which hospitals could, under section 39. */
  information: boolean | null
  onInformation: (value: boolean) => void
  /** What settles which health body it is asked of. */
  informationFrom: InformationFrom | null
  onInformationFrom: (value: InformationFrom) => void
  /** Sentencing is adjourned for medical evidence, so whether the Defendant is remanded to
   * hospital for it is asked. */
  reporting: boolean
  impracticable: boolean | null
  onImpracticable: (value: boolean) => void
  suspicion: boolean | null
  onSuspicion: (value: boolean) => void
  reportWithin: boolean | null
  onReportWithin: (value: boolean) => void
  /** The Defendant is to go to a hospital, so when, and where until then, is asked. */
  admission: boolean
  hospitalName: string
  onHospitalName: (value: string) => void
  today: boolean | null
  onToday: (value: boolean) => void
  safety: SafePlace | null
  onSafety: (value: SafePlace) => void
  safetyName: string
  onSafetyName: (value: string) => void
  /** How many offences are dealt with here, for the notice to agree with. */
    offences: number
  /** One of the charges going up is triable either way, without which there is no committing it under section 14. */
  eitherWay: boolean
  /** One of the charges is punishable with imprisonment, and so can be committed for a restriction order. */
  restrictable: boolean

  /** Whether a guardianship order is the most suitable method instead. */
  guardianship: boolean | null
  onGuardianship: (value: boolean) => void
  /** Whether there is a guardian willing to act, and which kind. */
  willing: boolean | null
  onWilling: (value: boolean) => void
  guardianKind: 'authority' | 'person' | null
  onGuardianKind: (value: 'authority' | 'person') => void
  guardianName: string
  onGuardianName: (value: string) => void
  /** Where there is none, whether the local social services authority is asked. */
  requestGuardian: boolean | null
  onRequestGuardian: (value: boolean) => void
  guardianFrom: GuardianFrom | null
  onGuardianFrom: (value: GuardianFrom) => void
  /** An offence punishable with imprisonment is before the court, without which
   * none of the hospital powers is available. */
  imprisonable: boolean
  /** An order the Crown Court made is taking the whole case there. */
  crownOrder: boolean
}) {
  // Asked on either route where sentencing is adjourned for want of a hospital.
  // And, where it is made, what settles which health body it goes to.
  const { ask, choices, body } = healthBody(informationFrom)
  const area = informationFrom?.area ?? null
  const byCouncil = area !== null || informationFrom?.noPostcode === true
  const informationQuestion = (
    <>
      <YesNo
        id="mental-information"
        label={
          <>
            Do you wish to request information about hospital admission availability from{' '}
            {/* In Wales it is a Local Health Board. */}
            {body?.endsWith('Health Board') ? inSentence(body) : 'the relevant integrated care board'} under{' '}
            <Law href={LAW.mha39.href}>{LAW.mha39.text}</Law>?
          </>
        }
        value={information}
        onChange={onInformation}
      />
      {information === true && (
        <PostcodeField
          id="mental-postcode"
          label="What is the postcode of the address where the Defendant resides, or last resided?"
          find={bodyForPostcode}
          onFound={(found) => onInformationFrom({ found })}
          settles={byCouncil || choices.length > 0 ? null : body}
          unknown={byCouncil}
          onUnknown={() => onInformationFrom({ noPostcode: true })}
        />
      )}
      {information === true && byCouncil && (
        <PickField
          id="mental-area"
          label="In which council area does the Defendant reside, or did the Defendant last reside?"
          placeholder="Search council areas or counties…"
          items={AREA_PICKS}
          without={hasAreas() ? null : 'council areas'}
          otherwise={{ value: ELSEWHERE, label: 'Outside England and Wales, or not known' }}
          value={area}
          onChange={(value) => onInformationFrom({ noPostcode: true, area: value })}
          settles={informationFrom?.ward || choices.length > 0 ? null : body}
        />
      )}
      {information === true && area !== null && wardPicks(area).length > 0 && (
        <PickField
          key={area}
          id="mental-ward"
          label="In which ward of that council area?"
          placeholder="Search wards…"
          items={wardPicks(area)}
          value={informationFrom?.ward ?? null}
          onChange={(ward) => onInformationFrom({ noPostcode: true, area, ward })}
          settles={choices.length > 0 ? null : body}
        />
      )}
      {information === true && (ask === 'body' || (body !== null && choices.length > 0)) && (
        <PickField
          key={`${area}-${informationFrom?.ward ?? ''}`}
          id="mental-body"
          label="Which health body appears to you to be appropriate?"
          placeholder="Search health bodies…"
          items={choices.map((name) => ({ value: name, label: name }))}
          without={hasAreas() ? null : 'health bodies'}
          value={body}
          onChange={(value) => onInformationFrom({ ...informationFrom, body: value })}
        />
      )}
    </>
  )

  const placeOfSafety = SAFE_PLACES.find((p) => p.value === safety)

  // The one of the two orders in view.
  const orderName = guardianship === true ? 'guardianship' : 'hospital'
  const inView =
    value === true && act === true && imprisonable && (hospital === true || guardianship === true)
  const seekingGuardian = inView && guardianship === true && doctors === true && evidence === true
  const guardianArea = guardianFrom?.area ?? null
  const guardianByCouncil = guardianArea !== null || guardianFrom?.noPostcode === true
  const authority = guardianAuthority(guardianFrom)
  const authorityNamed = authority.area ? `Local social services authority for ${authority.area}` : null

  return (
    <Section
      id="sentence-mental"
      title="Mental Health"
      guideline={{ label: 'View overarching guideline', href: MENTAL_DISORDERS }}
    >
      <YesNo
        id="mental"
        label="Does the Defendant appear to have a mental disorder, developmental disorder or neurological impairment?"
        value={value}
        onChange={onChange}
      />
      {/* Whether it is the thing the Act means, since that — and not the guideline's
          three kinds of condition — is what the statutory powers turn on. Not asked where
          nothing here is punishable with imprisonment: every one of those powers needs
          an offence that is, so the answer could change nothing. Nor where the Crown Court is
          to deal with everything, when what follows is for that court. */}
      {value === true && imprisonable && !crownOrder && (
        <YesNo
          id="mental-act"
          label="Is there reason to suspect the Defendant has a “mental disorder” within the meaning of the Mental Health Act 1983?"
          hint={MENTAL_DISORDER}
          value={act}
          onChange={onAct}
        />
      )}
      {/* Section 37's own test, once there is a disorder the Act covers. Only for an
          offence punishable with imprisonment: there is no power to make the order
          for any other. */}
      {value === true && act === true && imprisonable && (
        <div className="mh-either" role="group" aria-labelledby="mental-most">
          <p className="mh-label" id="mental-most">
            Is the most suitable method of disposing of the case to:
          </p>
          <p className="mh-hint">Only one method can be the most suitable.</p>
          <YesNo
            id="mental-hospital"
            label={
              <>
                <span className="mh-either__name">Hospital order</span>
                admit and detain the Defendant in hospital for mental health treatment under{' '}
                <Law href={LAW.mha37.href}>{LAW.mha37.text}</Law>?
              </>
            }
            value={hospital}
            onChange={onHospital}
          />
          <YesNo
            id="mental-guardianship"
            label={
              <>
                <span className="mh-either__name">Guardianship order</span>
                place the Defendant under the guardianship of a local social services authority or
                another person, to live in the community, under{' '}
                <Law href={LAW.mha37.href}>{LAW.mha37.text}</Law>?
              </>
            }
            value={guardianship}
            onChange={onGuardianship}
          />
        </div>
      )}
            {/* Whether the evidence is there, and only then what it shows: section 37(2)(a)
          requires the court to be satisfied of these things on two doctors' evidence. */}
      {inView && (
        <YesNo
          id="mental-doctors"
          label={
            <>
              Do you have written or oral evidence from two registered medical practitioners, at
              least one of whom is approved under <Law href={LAW.mha12.href}>{LAW.mha12.text}</Law>, regarding the Defendant?
            </>
          }
          value={doctors}
          onChange={onDoctors}
        />
      )}
      {inView && doctors === true && (
        <YesNo
          id="mental-evidence"
          label="Are you satisfied, based on written or oral evidence from two registered medical practitioners, that:"
          parts={[
            'the Defendant is indeed suffering from a mental disorder within the meaning of the Mental Health Act 1983',
            ...(guardianship === true
              ? ['the disorder is of a nature or degree that warrants the Defendant’s reception into guardianship']
              : [
                  'the disorder is of a nature or degree that makes it appropriate to detain the Defendant in hospital for medical treatment',
                  'appropriate medical treatment is available for the Defendant',
                ]),
          ]}
          hint={MENTAL_DISORDER}
          value={evidence}
          onChange={onEvidence}
        />
      )}
      {/* The considerations are the Act's, the same in section 41 for the Crown Court,
          which makes the order, and section 43 for this court, which commits for it. */}
      {value === true && act === true && restrictable && hospital === true && doctors === true && evidence === true && (
        <YesNo
          id="mental-restriction"
          label="Considering:"
          parts={[
            `the nature of the ${offences === 1 ? 'offence' : 'offences'}`,
            'the antecedents of the Defendant',
            'the risk of the Defendant committing further offences if set at large',
          ]}
          ending={
            <>
              does it appear to you that a Restriction Order should be made under{' '}
              <Law href={LAW.mha41.href}>{LAW.mha41.text}</Law>, which, among other things, means
              that the Defendant cannot be discharged, granted leave of absence or transferred
              without permission from the Secretary of State for Justice (in practice, the MoJ)?
            </>
          }
          value={restriction}
          onChange={onRestriction}
        />
      )}
      {/* By which power the case goes up for the order. It turns on this court's
          ordinary powers because of what the Crown Court is left with if it makes no
          hospital order: everything on a section 14 committal, but on a section 43 one
          only what this court could have done (section 43(2)(b)). */}
      {value === true &&
        act === true &&
        imprisonable &&
        hospital === true &&
        doctors === true &&
        evidence === true &&
        restriction === true && (
          <div className="mh-notice" role="status">
            <p className="mh-notice__title">
              <span aria-hidden="true">⚠</span>
              <span>
                A Restriction Order under <Law href={LAW.mha41.href}>{LAW.mha41.text}</Law> can only
                be made by the Crown Court.
              </span>
            </p>
            <p>
              {eitherWay && (
                <>
                  If your sentencing powers are insufficient for the{' '}
                  {offences === 1 ? 'offence' : 'offences'} anyway (if, hypothetically, a hospital order
                  wasn’t sought, and you only consider “standard” disposals), you should as usual commit
                  under <Law href={LAW.s14.href}>{LAW.s14.text}</Law>.{' '}
                </>
              )}
              {eitherWay ? 'If your sentencing powers are sufficient, you' : 'You'} should commit under{' '}
              <Law href={LAW.mha43.href}>{LAW.mha43.text}</Law>, in which case the Crown Court would
              only be able to either make the hospital order (with or without a restriction order)
              or sentence with powers limited to Magistrates’ Court powers.
            </p>
          </div>
        )}
      {inView &&
        doctors === true &&
        evidence === false && (
          <Options
            id="mental-without-evidence"
            label={`Do you wish to adjourn sentencing for further medical evidence regarding the Defendant to be presented, or continue sentencing without making a ${orderName} order?`}
            options={[
              { value: 'adjourn', label: 'Adjourn Sentencing' },
              { value: 'continue', label: 'Continue Sentencing' },
            ]}
            value={withoutEvidence}
            onChange={onWithoutEvidence}
          />
        )}
      {/* Section 44: on a committal for the order, the Defendant can be sent to hospital
          instead of into custody, on this evidence. */}
      {value === true &&
        act === true &&
        imprisonable &&
        hospital === true &&
        doctors === true &&
        evidence === true &&
        restriction === true && (
          <YesNo
            id="mental-until"
            label="Are you satisfied by written or oral evidence from either:"
            parts={[
              'an approved clinician who would have overall responsibility for the Defendant’s case',
              'or a person representing the managers at a hospital,',
            ]}
            ending="that there are arrangements to admit the Defendant to a hospital until the Crown Court disposes of the case?"
            value={until}
            onChange={onUntil}
          />
        )}
      {value === true &&
        act === true &&
        imprisonable &&
        hospital === true &&
        doctors === true &&
        evidence === true &&
        restriction === true &&
        until === false && (
          <Options
            id="mental-without"
            label="Do you wish to adjourn sentencing for evidence to be brought regarding hospital admission arrangements until the Crown Court sentences, or simply remand the Defendant in custody?"
            hint={
              <>
                A Defendant remanded in custody can be later transferred to a hospital under{' '}
                <Law href={LAW.mha48.href}>{LAW.mha48.text}</Law> by the Secretary of State for
                Justice (in practice, the MoJ).
              </>
            }
            options={[
              { value: 'adjourn', label: 'Adjourn Sentencing' },
              { value: 'custody', label: 'Remand in Custody' },
            ]}
            value={without}
            onChange={onWithout}
          />
        )}
      {value === true &&
        act === true &&
        imprisonable &&
        hospital === true &&
        doctors === true &&
        evidence === true &&
        restriction === true &&
        until === false &&
        without === 'adjourn' &&
        informationQuestion}
      {/* Where there is no power to make the order, the page says so in the question's
          place, as it does for a community order, rather than falling silent. */}
      {value === true && !imprisonable && (
        <div className="mh-notice" role="status">
          <p className="mh-notice__title">
            <span aria-hidden="true">⚠</span>
            <span>
              Under <Law href={LAW.mha37.href}>{LAW.mha37.text}</Law>, because{' '}
              {offences === 1
                ? 'the offence being sentenced in the Magistrates’ Court is not punishable with imprisonment'
                : 'none of the offences being sentenced in the Magistrates’ Court is punishable with imprisonment'}
              , neither a hospital order nor a guardianship order is available.
            </span>
          </p>
        </div>
      )}
      {/* No restriction order, so this court makes the hospital order itself — on the same
          evidence as a committal to hospital needs, but of admission within 28 days. */}
      {value === true &&
        act === true &&
        imprisonable &&
        hospital === true &&
        doctors === true &&
        evidence === true &&
        restriction === false && (
          <YesNo
            id="mental-within"
            label="Are you satisfied by written or oral evidence from either:"
            parts={[
              'an approved clinician who would have overall responsibility for the Defendant’s case',
              'or a person representing the managers at a hospital,',
            ]}
            ending="that there are arrangements to admit the Defendant to a hospital within 28 days?"
            value={within}
            onChange={onWithin}
          />
        )}
      {value === true &&
        act === true &&
        imprisonable &&
        hospital === true &&
        doctors === true &&
        evidence === true &&
        restriction === false &&
        within === false && (
          <div className="mh-notice" role="status">
            <p className="mh-notice__title">
              <span aria-hidden="true">⚠</span>
              <span>
                Under <Law href={LAW.mha37.href}>{LAW.mha37.text}</Law>, a hospital order cannot be
                made without evidence of arrangements to admit the Defendant within 28 days.{' '}
                {ADJOURN}
              </span>
            </p>
          </div>
        )}
      {value === true &&
        act === true &&
        imprisonable &&
        hospital === true &&
        doctors === true &&
        evidence === true &&
        restriction === false &&
        within === false &&
        informationQuestion}
      {/* Section 37(6): a guardianship order needs a guardian willing to act. */}
      {seekingGuardian && (
        <YesNo
          id="mental-willing"
          label="Are you satisfied that a local social services authority, or another person approved by one, is willing to receive the Defendant into guardianship?"
          value={willing}
          onChange={onWilling}
        />
      )}
      {seekingGuardian && willing === true && (
        <Options
          id="mental-guardian"
          label="Who is to be the guardian?"
          options={[
            { value: 'authority', label: 'Local social services authority' },
            { value: 'person', label: 'Another person' },
          ]}
          value={guardianKind}
          onChange={onGuardianKind}
        />
      )}
      {seekingGuardian && willing === true && guardianKind === 'authority' && (
        <PickField
          id="mental-guardian-name"
          label="What is the name of the local social services authority?"
          placeholder="Search areas…"
          items={AUTHORITY_PICKS}
          without={hasAreas() ? null : 'local social services authorities'}
          value={guardianPicked(guardianName)}
          onChange={(name) => onGuardianName(name ?? '')}
        />
      )}
      {seekingGuardian && willing === true && guardianKind === 'person' && (
        <Field id="mental-guardian-name" label="What is the name of the person?">
          <Text
            id="mental-guardian-name-box"
            labelledBy="mental-guardian-name"
            value={guardianName}
            onChange={onGuardianName}
          />
        </Field>
      )}
      {seekingGuardian && willing === false && (
        <>
          <div className="mh-notice" role="status">
            <p className="mh-notice__title">
              <span aria-hidden="true">⚠</span>
              <span>
                Under <Law href={LAW.mha37s6.href}>{LAW.mha37s6.text}</Law>, a guardianship order
                cannot be made unless an authority or person is willing to receive the Defendant
                into guardianship. {ADJOURN}
              </span>
            </p>
          </div>
          <YesNo
            id="mental-request-guardian"
            label={
              <>
                Do you wish to request information about guardianship from the local social services
                authority under <Law href={LAW.mha39A.href}>{LAW.mha39A.text}</Law>?
              </>
            }
            value={requestGuardian}
            onChange={onRequestGuardian}
          />
        </>
      )}
      {seekingGuardian && willing === false && requestGuardian === true && (
        <>
          <PostcodeField
            id="mental-guardian-postcode"
            label="What is the postcode of the address where the Defendant resides, or last resided?"
            find={authorityForPostcode}
            onFound={(found) => onGuardianFrom({ found })}
            settles={guardianByCouncil || authority.open ? null : authorityNamed}
            unknown={guardianByCouncil}
            onUnknown={() => onGuardianFrom({ noPostcode: true })}
          />
          {guardianByCouncil && (
            <PickField
              id="mental-guardian-area"
              label="In which council area does the Defendant reside, or did the Defendant last reside?"
              placeholder="Search council areas or counties…"
              items={AREA_PICKS}
              without={hasAreas() ? null : 'council areas'}
              otherwise={{ value: ELSEWHERE, label: 'Outside England and Wales, or not known' }}
              value={guardianArea}
              onChange={(area) => onGuardianFrom({ noPostcode: true, area })}
              settles={authority.open ? null : authorityNamed}
            />
          )}
          {authority.open && (
            <PickField
              id="mental-guardian-authority"
              label="Which local social services authority appears to you to be appropriate?"
              placeholder="Search areas…"
              items={AUTHORITY_PICKS}
              without={hasAreas() ? null : 'local social services authorities'}
              value={authority.area}
              onChange={(chosen) => onGuardianFrom({ ...guardianFrom, chosen })}
            />
          )}
        </>
      )}
      {/* A remand to hospital for the report, on what section 35(3) and (4) require. Any No
          leaves the ordinary choice between bail and custody. */}
      {reporting && (
        <YesNo
          id="mental-impracticable"
          label={
            <>
              Would it be impracticable for reports to be made on the Defendant’s medical condition
              if they were released on bail, and so are you seeking hospital detention under{' '}
              <Law href={LAW.mha35.href}>{LAW.mha35.text}</Law> for the purposes of producing the
              reports?
            </>
          }
          value={impracticable}
          onChange={onImpracticable}
        />
      )}
      {reporting && impracticable === true && (
        <YesNo
          id="mental-suspicion"
          label={
            <>
              Are you satisfied by written or oral evidence from one registered medical
              practitioner approved under <Law href={LAW.mha12.href}>{LAW.mha12.text}</Law> that there is reason to suspect the Defendant is
              suffering from a mental disorder within the meaning of the Mental Health Act 1983?
            </>
          }
          hint={MENTAL_DISORDER}
          value={suspicion}
          onChange={onSuspicion}
        />
      )}
      {reporting && impracticable === true && suspicion === false && (
        <div className="mh-notice" role="status">
          <p className="mh-notice__title">
            <span aria-hidden="true">⚠</span>
            <span>
              Detention in hospital under <Law href={LAW.mha35.href}>{LAW.mha35.text}</Law> is not
              possible without at least one report from a{' '}
              <span style={{ whiteSpace: 'nowrap' }}>Section 12-approved</span> registered medical
              practitioner.{' '}
              {/* Without two doctors' evidence the adjournment is under section 11, whose
                  subsection (3) makes the examination a condition of any bail. */}
              {doctors === false ? ADJOURN_CONDITIONAL : ADJOURN}
            </span>
          </p>
        </div>
      )}
      {reporting && impracticable === true && suspicion === true && (
        <YesNo
          id="mental-report-within"
          label="Are you satisfied by written or oral evidence from either:"
          parts={[
            'an approved clinician who would be responsible for making the reports',
            'or a person representing the managers at a hospital,',
          ]}
          ending="that there are arrangements to admit the Defendant to a hospital within 7 days?"
          value={reportWithin}
          onChange={onReportWithin}
        />
      )}
      {reporting && impracticable === true && suspicion === true && reportWithin === false && (
        <div className="mh-notice" role="status">
          <p className="mh-notice__title">
            <span aria-hidden="true">⚠</span>
            <span>
              Detention in hospital under <Law href={LAW.mha35.href}>{LAW.mha35.text}</Law> is not
              possible without evidence of arrangements to admit the Defendant to a hospital within 7
              days. {ADJOURN}
            </span>
          </p>
        </div>
      )}
      {/* Section 39 reaches this because a hospital order is what the court has in mind; it
          does not reach a remand for a report on its own, so not where guardianship is. */}
      {reporting &&
        hospital === true &&
        impracticable === true &&
        suspicion === true &&
        reportWithin === false &&
        informationQuestion}
      {/* The same for a remand for a report, a hospital order made here and a committal to
          hospital. */}
      {admission && (
        <Field id="mental-hospital-name" label="What is the name of the hospital?">
          <Text
            id="mental-hospital-name-box"
            labelledBy="mental-hospital-name"
            value={hospitalName}
            onChange={onHospitalName}
            placeholder="e.g. Chase Farm Hospital"
          />
        </Field>
      )}
      {admission && (
        <YesNo id="mental-today" label="Can the Defendant be admitted today?" value={today} onChange={onToday} />
      )}
      {admission && today === false && (
        <Options
          id="mental-safety"
          label={
            <>
              Which place of safety, within the meaning of{' '}
              <Law href={LAW.mha55.href}>{LAW.mha55.text}</Law>, should the Defendant be held in
              until admission to hospital?
            </>
          }
          options={SAFE_PLACES}
          value={safety}
          onChange={onSafety}
        />
      )}
      {admission && today === false && placeOfSafety && (
        <Field id="mental-safety-name" label={placeOfSafety.ask}>
          <Text
            id="mental-safety-name-box"
            labelledBy="mental-safety-name"
            value={safetyName}
            onChange={onSafetyName}
            placeholder={placeOfSafety.example}
          />
        </Field>
      )}
    </Section>
  )
}
