import { useId } from 'react';
import { useLocation } from 'wouter';
import { tp } from '@/i18n/phase2';
import { Modal } from '../ui/Modal';
import { PageFrame } from '../ui/PageFrame';

/**
 * The "no access" modal of the platform Admin (DS 8.15, STORY-055): shown when an Admin who is not a member of a team opens something that
 * belongs to its members. Nothing of the team is requested or drawn; the modal says what the Admin role is for and offers the Admin area.
 * Slice 7 uses it for the tactic pages as well.
 */
export function NoAccessAdmin() {
  const titleId = useId();
  const [, navigate] = useLocation();
  const toAdmin = (): void => navigate('/admin', { replace: true });
  return (
    <PageFrame title={tp('noaccess.title')} testId="no-access-page">
      <Modal titleId={titleId} onClose={toAdmin} testId="admin-no-access">
        <h2 id={titleId}>
          <span aria-hidden="true">🔒 </span>
          {tp('noaccess.title')}
        </h2>
        <p>{tp('noaccess.body')}</p>
        <div className="row-end">
          <button type="button" className="btn" onClick={() => navigate('/', { replace: true })} data-testid="no-access-board">{tp('noaccess.board')}</button>
          <button type="button" className="btn primary" data-autofocus onClick={toAdmin} data-testid="no-access-admin">{tp('noaccess.admin')}</button>
        </div>
      </Modal>
    </PageFrame>
  );
}
