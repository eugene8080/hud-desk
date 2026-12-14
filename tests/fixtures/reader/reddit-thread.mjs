const row = (author, body, children = [], extra = {}) => ({ kind: 't1', data: {
  author, body, replies: { data: { children } }, ...extra,
} });
const more = { kind: 'more', data: { count: 37 } };
export const listing = { kind: 'Listing', data: { children: [{ kind: 't3', data: {
  subreddit: 'fixture_garden', title: 'Seeds for the playground', permalink: '/r/fixture_garden/comments/abc12/seeds/',
  author: 'sample_grower', selftext: 'Good spot for our \\#3 bed &amp; carrots.', is_self: true, num_comments: 15, score: 25,
} }] } };
export const thread = [listing, { data: { children: [
  row('small_pots', 'Small pots work well too. We kept ours in the shade until the last frost to avoid losing the first leaves.',
    [row('sample_grower', 'Thanks \\*for the tip\\* &amp; the note about the frost.', [
      row('frost_line', 'I used cold frames.',
        [row('frame_builder', 'I can bring one.',
          [row('deep_reply', 'The extra frame is by the shed.', [row('deepest_reply', 'I found it.')])])]),
      more,
    ], { is_submitter: true })], { score: 10 }),
  row('[deleted]', '[removed]', [row('kept_reply', 'The reply is still here.')]),
  row('spring_planter', 'Start in early spring.', [], { score: 42 }),
  row('pinned_rules', 'Pinned rules', [], { stickied: true }),
] } }];
