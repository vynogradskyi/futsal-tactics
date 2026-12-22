/** English messages of the account screens (phase 2): login, join, teams, profile. ICU MessageFormat. Loaded only by builds that have accounts. */
export const enPhase2 = {
  // entry button and loading
  'account.login': 'Log in',
  'account.loading': 'Loading login…',
  'account.loadFailed': 'Login could not be loaded. Check your connection and try again.',
  'account.notAvailable': 'Login is not available in this version yet. The board works as usual.',
  'session.checking': 'Checking your session…',

  // login screen (DS 8.6)
  'login.title': 'Log in',
  'login.lead': 'Log in to save and share tactics. Your board stays exactly as it is.',
  'login.noPassword': 'No password is needed.',
  'login.telegramOnly': 'Telegram is required for now.',
  'login.telegramLater': 'Real Telegram login is not switched on in this build.',
  'login.telegram': 'Log in with Telegram',
  'login.close': 'Close',
  'login.working': 'Waiting…',
  'login.failed': "We couldn't log you in. Try again.",
  'login.rateLimited': 'Too many attempts. Wait a minute and try again.',

  // refusal without an invitation (DS 8.6, C-09)
  'invited.title': 'You are not invited yet',
  'invited.body': 'Your Telegram account is fine, but this board is open to invited people only. Ask a team admin for an invitation, then open their link.',
  'invited.nothingSaved': 'Nothing was saved: no account was created for you.',
  'invited.back': 'Back to the board',

  // a link that cannot be used (one neutral page for every reason)
  'invite.unavailable.title': 'This invitation is not available',
  'invite.unavailable.body': 'The link may have been used, may have expired or may not be right. Ask a team admin for a new one.',

  // local test login (fake builds only)
  'dev.title': 'Local test login',
  'dev.note': 'For local testing only. These are invented people; nothing here is real.',
  'dev.persona': '{name}, {kind, select, admin {Admin} teamAdmin {team admin} player {player} former {former member} other {no invitation}}',
  'dev.tools': 'Local test tools',
  'dev.invite.title': 'Create a test invitation link',
  'dev.invite.as': 'Create as',
  'dev.invite.team': 'Team',
  'dev.invite.role': 'Role',
  'dev.invite.create': 'Create link',
  'dev.invite.result': 'Invitation link',
  'dev.invite.failed': 'That person may not create this invitation.',

  // join (DS 8.10)
  'join.title': 'Join a team',
  'join.checking': 'Checking the invitation…',
  'join.lead': 'You are invited to join {team}.',
  'join.login': 'Log in to join',
  'join.accept': 'Join {team}',
  'join.noToken': 'Open your invitation link again to join. The link is not kept when the page is reloaded.',
  'join.quota': 'You are in 5 teams already. Leave one before joining another.',
  'join.failed': 'We could not add you to the team. Try again.',

  // account menu and pages
  'menu.open': 'Account menu: {name}',
  'menu.teams': 'Teams',
  'menu.logout': 'Log out',
  'page.back': 'Back to the board',
  'page.loading': 'Loading…',
  'page.error': 'Something went wrong. Try again.',
  'notfound.title': 'Not found',
  'notfound.body': 'This page does not exist or is not available to you.',

  // teams (slice 6 fills the content)
  'teams.title': 'Teams',
  'teams.count': '{count, plural, one {# team} other {# teams}}',
  'teams.empty.title': "You're not in a team yet",
  'teams.empty.body': 'Tactics are saved in a team. Ask a team admin to invite you. Until then the board works as it does for a guest.',
  'teams.empty.admin': 'You are not a member of a team. Teams are managed in the Admin area.',
  'teams.openAdmin': 'Open Admin',
  'teams.role': 'Your role: {role}',
  'team.members': '{count, plural, one {# member} other {# members}}',
  'team.soon': 'Members, invitations and tactics of this team arrive in the next release.',
  'admin.title': 'Admin',
  'admin.soon': 'Creating teams and appointing team admins arrive in the next release.',

  // roles
  'role.admin': 'Admin',
  'role.teamAdmin': 'Team admin',
  'role.player': 'Player',

  // profile (DS 8.7)
  'profile.title': 'Profile',
  'profile.name': 'Display name',
  'profile.name.counter': '{used}/{max}',
  'profile.name.help': 'The people in your team see this name.',
  'profile.language': 'Language',
  'profile.language.en': 'English',
  'profile.language.ru': 'Русский',
  'profile.language.uk': 'Українська',
  'profile.language.note': 'Only English is translated so far. Your choice is kept for when more languages arrive.',
  'profile.roles': 'Roles',
  'profile.roles.none': 'No role yet',
  'profile.teams': 'Teams',
  'profile.teams.none': 'You are not in a team.',
  'profile.save': 'Save changes',
  'profile.saved': 'Saved.',
  'profile.saveFailed': 'Could not save. Use 1 to 30 plain characters and try again.',
  'profile.logout': 'Log out',
  'profile.delete.note': 'Deleting your account is not available yet.',
} as const;

export type Phase2Key = keyof typeof enPhase2;
