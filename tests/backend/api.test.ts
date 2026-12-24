import { memoryFactory } from '../support/api';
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

// The same suites run over FirestoreStore against the emulator in slice 4 (tests/backend/api.emu.test.ts, one `factory` each).
describeAuthApi('MemoryStore', memoryFactory);
describeTeamsApi('MemoryStore', memoryFactory);
describeInvitationsApi('MemoryStore', memoryFactory);
describeMembersApi('MemoryStore', memoryFactory);
describeTacticsApi('MemoryStore', memoryFactory);
describeCommentsApi('MemoryStore', memoryFactory);
describeHttpApi('MemoryStore', memoryFactory);
describeScaleApi('MemoryStore', memoryFactory);
describeIdempotencyApi('MemoryStore', memoryFactory);
describeAccountApi('MemoryStore', memoryFactory);
