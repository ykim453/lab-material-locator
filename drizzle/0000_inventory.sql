CREATE TABLE inventory (
  id integer PRIMARY KEY CHECK (id = 1),
  revision integer NOT NULL CHECK (revision > 0),
  snapshot text NOT NULL
);
