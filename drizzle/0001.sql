CREATE TABLE challenges (id TEXT PRIMARY KEY, value TEXT UNIQUE, kind TEXT, uid TEXT, sid TEXT, label TEXT, expires INTEGER);
CREATE TABLE keys (id TEXT PRIMARY KEY, uid TEXT, label TEXT, pub TEXT, counter INTEGER, created INTEGER, UNIQUE(uid,label));
CREATE TABLE sessions (sid TEXT PRIMARY KEY, uid TEXT, kid TEXT, expires INTEGER);
CREATE TABLE notes (uid TEXT PRIMARY KEY, content TEXT);
CREATE INDEX keys_owner ON keys(uid);
