import { firestoreFactory } from '../support/emu';
import { describeAccountApi } from './api/account.suite';
import { describeAuthApi } from './api/auth.suite';
import { describeCommentsApi } from './api/comments.suite';
import { describeHttpApi } from './api/http.suite';
import { describeIdempotencyApi } from './api/idempotency.suite';
import { describeInvitationsApi } from './api/invitations.suite';
import { describeMembersApi } from './api/members.suite';
import { describeScaleApi } from './api/scale.suite';
import { describeTacticsApi } from './api/tactics.suite';
import { describeTeamsApi } from './api/teams.suite';

// The slice 3 API suites over FirestoreStore on the local emulator (the same suites run over MemoryStore in tests/backend/api.test.ts).
describeAuthApi('FirestoreStore', firestoreFactory);
describeTeamsApi('FirestoreStore', firestoreFactory);
describeInvitationsApi('FirestoreStore', firestoreFactory);
describeMembersApi('FirestoreStore', firestoreFactory);
describeTacticsApi('FirestoreStore', firestoreFactory);
describeCommentsApi('FirestoreStore', firestoreFactory);
describeHttpApi('FirestoreStore', firestoreFactory);
describeScaleApi('FirestoreStore', firestoreFactory);
describeIdempotencyApi('FirestoreStore', firestoreFactory);
describeAccountApi('FirestoreStore', firestoreFactory);
