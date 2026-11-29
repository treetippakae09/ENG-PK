function call(action, payload, token, method) {
  var res = handleRequest_({ action: action, payload: payload || {}, token: token }, method || 'POST');
  return res;
}
function assert(c, m) { if (!c) { print('FAIL: ' + m); FAILS++; } else print('ok  - ' + m); }
var FAILS = 0;
var r1 = initializeDatabase();
assert(r1.created.length === Object.keys(SCHEMA).length, 'creates all ' + Object.keys(SCHEMA).length + ' sheets');
assert(rowsOf_('Classrooms').length === 15, '15 classrooms seeded');
assert(rowsOf_('GradeLevels').length === 6, '6 grades');
// idempotency
var r2 = initializeDatabase();
resetTableCache_();
assert(r2.created.length === 0 && rowsOf_('Classrooms').length === 15 && rowsOf_('Admins').length === 1, 'rerun is idempotent');
// existing sheet missing columns + user data preserved
var sh = MOCK_SS.sheets['Calendar']; sh.data = [['eventId','title','myCustomCol'],['e1','User event','keep me']];
var r3 = initializeDatabase(); resetTableCache_();
assert(sh.data[1][2] === 'keep me' && sh.data[0].indexOf('eventStart') > 2, 'adds missing columns, keeps user data: ' + JSON.stringify(r3.columnsAdded.Calendar));
// foreign sheet untouched
MOCK_SS.insertSheet('Judges'); // already exists; test foreign: replace
MOCK_SS.sheets['Certificates'].data = [['foo','bar'],['1','2']];
var r4 = initializeDatabase();
assert(r4.warnings.length === 1 && MOCK_SS.sheets['Certificates'].data[0].length === 2, 'foreign sheet left alone with warning');
MOCK_SS.sheets['Certificates'].data = []; initializeDatabase();

// GET restrictions
assert(call('adminLogin', {username:'admin',password:'1234'}, null, 'GET').errorCode === 'METHOD_NOT_ALLOWED', 'login over GET rejected');
assert(call('getAdminDashboard', {}, null).errorCode === 'UNAUTHORIZED', 'admin API without token rejected');
assert(call('getAdminDashboard', {}, 'bogus').errorCode === 'SESSION_EXPIRED', 'bogus token rejected');
assert(call('noSuchAction').errorCode === 'UNKNOWN_ACTION', 'unknown action rejected');
// login
var bad = call('adminLogin', {username:'admin',password:'wrong'});
assert(bad.errorCode === 'INVALID_CREDENTIALS', 'wrong password: ' + bad.message);
var login = call('adminLogin', {username:'Admin',password:'1234'});
assert(login.success && login.data.mustChangePassword === true, 'login ok, must change password');
var T = login.data.token;
assert(call('getAdminDashboard', {}, T).success, 'dashboard with token');
assert(call('updateSettings', {settings:{eventName:'X'}}, T).errorCode === 'PASSWORD_CHANGE_REQUIRED', 'writes blocked until password changed');
assert(call('changeAdminPassword', {currentPassword:'1234', newPassword:'short'}, T).errorCode === 'WEAK_PASSWORD', 'weak password rejected');
var ch = call('changeAdminPassword', {currentPassword:'1234', newPassword:'Xmas2026pk'}, T);
assert(ch.success, 'password changed');
assert(call('adminLogin', {username:'admin',password:'1234'}).errorCode === 'INVALID_CREDENTIALS', 'old password no longer works');
// lockout
for (var i=0;i<5;i++) call('adminLogin', {username:'admin',password:'nope'});
assert(call('adminLogin', {username:'admin',password:'Xmas2026pk'}).errorCode === 'LOGIN_LOCKED', 'locked after 5 fails');
for (var k in _cache) if (k.indexOf('loginfail_')===0) delete _cache[k];
// settings
var up = call('updateSettings', {settings:{eventStart:'2026-12-24T08:30', slogan:'=HYPERLINK("x")', animationEnabled:false}}, T);
assert(up.success && up.data.settings.eventStart === '2026-12-24T08:30:00+07:00', 'datetime normalised to +07:00');
resetTableCache_();
var sRow = rowsOf_('Settings').filter(function(r){return r.key==='slogan'})[0];
assert(sRow.value === '=HYPERLINK("x")', 'formula stored as text (sanitised on write)');
assert(call('updateSettings', {settings:{hacker:'1'}}, T).errorCode === 'VALIDATION_ERROR', 'unknown setting rejected');
var pub = call('getPublicSettings', {}, null, 'GET');
assert(pub.success && pub.data.animationEnabled === false && !('registrationAutoConfirm' in pub.data), 'public settings typed & private keys hidden');
// structure
var st = call('getSchoolStructure', {}, null, 'GET').data;
assert(st.length === 2 && st[1].grades[0].classrooms.length === 3, 'structure nested');
var g4 = st[1].grades[0];
var add = call('updateClassrooms', {items:[{gradeId:g4.gradeId, classroomName:'ม.4/4', roomNumber:4, sortOrder:4}]}, T);
assert(add.success, 'add classroom');
assert(call('updateClassrooms', {items:[{gradeId:g4.gradeId, classroomName:'ม.4/4'}]}, T).errorCode === 'DUPLICATE', 'duplicate classroom rejected');
var off = call('updateClassrooms', {items:[{classroomId:add.data[0].classroomId, gradeId:g4.gradeId, classroomName:'ม.4/4', status:'inactive'}]}, T);
assert(off.success && call('getClassrooms', {gradeId:g4.gradeId}, null, 'GET').data.length === 3, 'deactivated classroom hidden publicly');
assert(call('getAdminStructure', {}, T).data[1].grades[0].classrooms.length === 4, 'admin sees inactive');
// home data with sample comp/division inserted directly
insertRow_('Competitions', {competitionId:'c1', nameTH:'ร้องเพลง', competitionType:'team', status:'published', sortOrder:1});
var lv = st[0];
var past = new Date(Date.now()-86400000), fut = new Date(Date.now()+86400000);
insertRow_('CompetitionDivisions', {divisionId:'d1', competitionId:'c1', educationLevelId:lv.educationLevelId, maxEntries:10, registrationStart:toIso_(past), registrationEnd:toIso_(fut), competitionStart:toIso_(new Date(Date.now()+5*86400000)), status:'active'});
insertRow_('Registrations', {registrationId:'r1', competitionId:'c1', divisionId:'d1', status:'confirmed'});
insertRow_('Participants', {participantId:'p1', registrationId:'r1', status:'active'});
insertRow_('Participants', {participantId:'p2', registrationId:'r1', status:'active'});
insertRow_('Announcements', {announcementId:'a1', title:'ข่าว', status:'active', category:'special', showInCalendar:true, eventStart:toIso_(fut), isPinned:true});
insertRow_('Announcements', {announcementId:'a2', title:'หมดอายุ', status:'active', publishEnd:toIso_(past)});
var home = call('getHomeData', {}, null, 'GET');
assert(home.success, 'home data ok ' + (home.message||''));
var h = home.data;
assert(h.currentStatus.phase === 'registration' && h.currentStatus.happeningNow.length === 1, 'status = registration with NOW event');
assert(h.statistics.teamCount === 1 && h.statistics.teamMembers === 2 && h.statistics.individualParticipants === 0 && h.statistics.openCompetitions === 1, 'stats separate teams/individuals');
assert(h.announcements.length === 1 && h.announcements[0].announcementId === 'a1', 'expired news hidden');
assert(h.upcomingEvents.length === 2, 'upcoming events from news+division: ' + h.upcomingEvents.length);
var comps = call('getPublicCompetitions', {}, null, 'GET').data;
assert(comps[0].divisions[0].remaining === 9 && comps[0].divisions[0].registrationState === 'open', 'division remaining/open');
// calendar dedupe: admin override hides
insertRow_('Calendar', {eventId:'x', sourceType:'division', sourceId:'d1', eventType:'competition', status:'hidden'});
var cal = call('getPublicCalendar', {}, null, 'GET').data.events;
assert(cal.filter(function(e){return e.eventType==='competition'}).length === 0, 'calendar override hides generated event');
var logs = call('getAuditLogs', {page:1}, T);
assert(logs.success && logs.data.total > 3, 'audit logs recorded: ' + logs.data.total);
assert(call('adminLogout', {}, T).success && call('getAdminDashboard', {}, T).errorCode === 'SESSION_EXPIRED', 'logout invalidates token');
var mig = migrateDatabase();
assert(mig.schemaVersion === CURRENT_SCHEMA_VERSION, 'migrate ok to v' + mig.schemaVersion);
print(FAILS ? FAILS + ' FAILURES' : 'ALL PASSED');
