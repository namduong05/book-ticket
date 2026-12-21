ALTER TABLE "Movie" ADD COLUMN "ratingAverage" DOUBLE PRECISION
  GENERATED ALWAYS AS (COALESCE("ratingSum"::double precision / NULLIF("ratingCount", 0), 0)) STORED;

UPDATE "Movie" m
SET "ratingSum" = totals.sum, "ratingCount" = totals.count
FROM (
  SELECT m.id, COALESCE(SUM(r.rating), 0) AS sum, COUNT(r.id) AS count
  FROM "Movie" m
  LEFT JOIN "Review" r ON r."movieId" = m.id AND NOT r."isHidden"
  GROUP BY m.id
) totals
WHERE m.id = totals.id;

CREATE FUNCTION update_public_movie_rating() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  old_weight integer := 0;
  new_weight integer := 0;
  old_rating integer := 0;
  new_rating integer := 0;
  movie_id uuid;
BEGIN
  IF TG_OP <> 'INSERT' THEN
    movie_id := OLD."movieId";
    IF NOT OLD."isHidden" THEN
      old_weight := 1;
      old_rating := OLD.rating;
    END IF;
  END IF;
  IF TG_OP <> 'DELETE' THEN
    movie_id := NEW."movieId";
    IF NOT NEW."isHidden" THEN
      new_weight := 1;
      new_rating := NEW.rating;
    END IF;
  END IF;
  IF old_weight <> new_weight OR old_rating <> new_rating THEN
    UPDATE "Movie" SET
      "ratingCount" = "ratingCount" + new_weight - old_weight,
      "ratingSum" = "ratingSum" + new_rating - old_rating
    WHERE id = movie_id;
  END IF;
  RETURN NULL;
END;
$$;

CREATE TRIGGER public_movie_rating
AFTER INSERT OR DELETE OR UPDATE OF rating, "isHidden" ON "Review"
FOR EACH ROW EXECUTE FUNCTION update_public_movie_rating();
