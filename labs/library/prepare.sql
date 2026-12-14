-- Внешние файлы TyDiQA-GoldP. Порядковый номер нужен для короткой адресации строк.
COPY (
  WITH corpus AS (
    SELECT id, title, context, question, answers.text AS answers, 'train' AS part FROM 'train.parquet'
    UNION ALL
    SELECT id, title, context, question, answers.text AS answers, 'validation' AS part FROM 'validation.parquet'
  )
  SELECT row_number() OVER (ORDER BY part, id) AS id, id AS source_id,
         title, context, question, answers, part
  FROM corpus WHERE starts_with(id, 'russian-') ORDER BY part, source_id
) TO 'questions.jsonl' (FORMAT JSON, ARRAY false);
