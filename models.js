
'use strict';

const mongoose = require('mongoose');

function createModel(name, collection) {
  const schema = new mongoose.Schema(
    { _id: { type: String } },
    {
      strict: false,
      versionKey: false,
      collection
    }
  );

  return mongoose.models[name] ||
    mongoose.model(name, schema);
}

const User = createModel('User', 'users');
const Appeal = createModel('Appeal', 'appeals');
const Notification = createModel('Notification', 'notifs');
const Event = createModel('Event', 'events');
const Ledger = createModel('Ledger', 'ledger');
const Audit = createModel('Audit', 'audit');

module.exports = {
  User,
  Appeal,
  Notification,
  Event,
  Ledger,
  Audit
};
