ALTER TABLE applications
  ADD COLUMN status TEXT NOT NULL DEFAULT 'applied'
    CHECK (status IN (
      'applied',
      'screening',
      'interviewing',
      'offer',
      'rejected',
      'withdrawn',
      'passed',
      'closed'
    ));
