import { tp } from '@/i18n/phase2';
import { PRIVACY_SECTIONS } from '../privacy';
import { PageFrame } from '../ui/PageFrame';

/**
 * The privacy notice (STORY-079): static text, no request, no login needed. `account` is false for a guest (no session is looked at); the page
 * itself has no footer link to itself.
 */
export function PrivacyPage({ account }: { readonly account: boolean }) {
  return (
    <PageFrame title={tp('privacy.title')} testId="privacy-page" account={account} footer={false}>
      <p className="p2-warn" data-testid="privacy-draft">{tp('privacy.draft')}</p>
      <p>{tp('privacy.intro')}</p>
      {PRIVACY_SECTIONS.map((s) => (
        <section key={s.id} aria-labelledby={`privacy-${s.id}`} className="p2-privacy">
          <h2 id={`privacy-${s.id}`}>{tp(s.heading)}</h2>
          {s.lead ? <p>{tp(s.lead)}</p> : null}
          {s.list ? (
            <ul>
              {s.list.map((k) => (
                <li key={k}>{tp(k)}</li>
              ))}
            </ul>
          ) : null}
          {s.paragraphs?.map((k) => <p key={k}>{tp(k)}</p>)}
        </section>
      ))}
    </PageFrame>
  );
}
