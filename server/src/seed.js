import { connectDatabase } from './database.js';

const samples = [
  ['Welcome email is missing', 'The new demo account did not receive its welcome email. Please check the delivery settings.', 'Alex Demo', 'technical', 'high', 'open'],
  ['Invite a teammate to the workspace', 'Please enable workspace access for our new sample teammate before the next session.', 'Morgan Demo', 'access', 'medium', 'in_progress'],
  ['Export button needs a clearer label', 'The monthly report export button is hard to find on a small screen. Suggest a clearer label.', 'Sam Demo', 'other', 'low', 'open'],
  ['Sample invoice total looks incorrect', 'The sample invoice displays an unexpected total after the discount was applied.', 'Taylor Demo', 'billing', 'high', 'in_progress'],
  ['Reset access to the demo portal', 'The demo portal access was reset and the sample account can sign in again.', 'Casey Demo', 'access', 'medium', 'resolved'],
  ['Report table overflows on mobile', 'The report columns extend beyond the viewport on a narrow mobile display.', 'Jordan Demo', 'technical', 'medium', 'open'],
  ['Add a second contact field', 'Our sample team would like an optional second contact field on the request form.', 'Riley Demo', 'other', 'low', 'open'],
  ['Clarify the billing period', 'Please explain the billing period displayed on the sample account summary page.', 'Jamie Demo', 'billing', 'low', 'resolved']
];

const { client, repository } = await connectDatabase();
try {
  for (const [index, sample] of samples.entries()) {
    const [title, description, requesterName, category, priority, status] = sample;
    const createdAt = new Date(Date.now() - (index + 1) * 3600000);
    const history = [{ from: null, to: 'open', at: createdAt }];
    if (status !== 'open') history.push({ from: 'open', to: 'in_progress', at: new Date(createdAt.getTime() + 600000) });
    if (status === 'resolved') history.push({ from: 'in_progress', to: 'resolved', at: new Date(createdAt.getTime() + 1200000) });
    await repository.collection.updateOne({ demoKey: `sample-${index + 1}` }, { $setOnInsert: {
      demoKey: `sample-${index + 1}`, title, description, requesterName, category, priority,
      status, version: history.length - 1, history, createdAt, updatedAt: history.at(-1).at
    } }, { upsert: true });
  }
  console.log('8 synthetic demo tickets are available. Existing tickets were preserved.');
} finally { await client.close(); }
