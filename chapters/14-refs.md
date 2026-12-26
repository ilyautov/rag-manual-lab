# Первоисточники {data-kicker="ПРИЛОЖЕНИЕ Б"}

::: lead
Номера в квадратных скобках отсылают к этому списку. Рядом с каждой работой указано, где в книге мы к ней обращаемся. Начать можно с обзора Gao и соавторов [2]. В нём описаны варианты поиска и подготовки ответа, которые мы разбирали на примерах «Полки» и вопросов к энциклопедическим статьям.
:::

::: refs
[1] Lewis P. et al. Retrieval-Augmented Generation for Knowledge-Intensive NLP Tasks. NeurIPS 2020. Параметрическая и непараметрическая память, исходная схема RAG (введение, глава 1). <https://arxiv.org/abs/2005.11401>

[2] Gao Y. et al. Retrieval-Augmented Generation for Large Language Models: A Survey. 2023. Обзор вариантов поиска, сборки контекста и оценки. <https://arxiv.org/abs/2312.10997>

[3] Robertson S., Zaragoza H. The Probabilistic Relevance Framework: BM25 and Beyond. Foundations and Trends in Information Retrieval 3(4), 2009, с. 333–389. Вывод и параметры BM25 (глава 4). <https://doi.org/10.1561/1500000019>

[4] Karpukhin V. et al. Dense Passage Retrieval for Open-Domain Question Answering. EMNLP 2020. Два кодировщика для вопросов и фрагментов (глава 5). <https://arxiv.org/abs/2004.04906>

[5] Malkov Yu. A., Yashunin D. A. Efficient and Robust Approximate Nearest Neighbor Search Using Hierarchical Navigable Small World Graphs. IEEE Transactions on Pattern Analysis and Machine Intelligence 42(4), 2020, с. 824–836. HNSW (глава 5). <https://doi.org/10.1109/TPAMI.2018.2889473>

Препринт статьи [5], 2016 год. <https://arxiv.org/abs/1603.09320>

[6] Cormack G. V., Clarke C. L. A., Büttcher S. Reciprocal Rank Fusion Outperforms Condorcet and Individual Rank Learning Methods. SIGIR 2009. RRF и k = 60 (глава 6). <https://doi.org/10.1145/1571941.1572114>

[7] Nogueira R., Cho K. Passage Re-ranking with BERT. 2019. Cross-encoder для второго этапа поиска (глава 7). <https://arxiv.org/abs/1901.04085>

[8] Carbonell J., Goldstein J. The Use of MMR, Diversity-Based Reranking for Reordering Documents and Producing Summaries. SIGIR 1998. Maximal Marginal Relevance (глава 7). <https://doi.org/10.1145/290941.291025>

[9] Liu N. F. et al. Lost in the Middle: How Language Models Use Long Contexts. Transactions of the Association for Computational Linguistics 12, 2024, с. 157–173. Зависимость от положения сведений в контексте (глава 7). <https://arxiv.org/abs/2307.03172>

[10] Järvelin K., Kekäläinen J. Cumulated Gain-Based Evaluation of IR Techniques. ACM Transactions on Information Systems 20(4), 2002. DCG и nDCG (глава 10). <https://doi.org/10.1145/582415.582418>

[11] Efron B. Bootstrap Methods: Another Look at the Jackknife. The Annals of Statistics 7(1), 1979. Bootstrap (глава 10). <https://doi.org/10.1214/aos/1176344552>

[12] Es S. et al. Ragas: Automated Evaluation of Retrieval Augmented Generation. EACL 2024, System Demonstrations, с. 150–158. Метрики опоры, релевантности ответа и контекста (глава 11). <https://aclanthology.org/2024.eacl-demo.16/>

[13] Zheng L. et al. Judging LLM-as-a-Judge with MT-Bench and Chatbot Arena. NeurIPS 2023, Datasets and Benchmarks Track. Согласие модели-судьи с людьми и её смещения (глава 11). <https://arxiv.org/abs/2306.05685>

[14] Cohen J. A Coefficient of Agreement for Nominal Scales. Educational and Psychological Measurement 20(1), 1960. Каппа Коэна (глава 11). <https://doi.org/10.1177/001316446002000104>

[15] Greshake K. et al. Not What You've Signed Up For: Compromising Real-World LLM-Integrated Applications with Indirect Prompt Injection. 2023. Инструкции внутри найденных данных (глава 12). <https://arxiv.org/abs/2302.12173>

[16] Утов И. Теория LLM и практика AI-лаборатории. Первая книга серии, глава о памяти и RAG. Издание v1.8. <https://github.com/ilyautov/llm-manual-lab/releases/tag/v1.8>

[17] Faysse M. et al. ColPali: Efficient Document Retrieval with Vision Language Models. Поиск по изображениям страниц документа (глава 2). <https://arxiv.org/abs/2407.01449>

[18] Formal T. et al. SPLADE v2: Sparse Lexical and Expansion Model for Information Retrieval. Нейросетевые веса и расширение термов (глава 5). <https://arxiv.org/abs/2109.10086>

[19] Santhanam K. et al. ColBERTv2: Effective and Efficient Retrieval via Lightweight Late Interaction. NAACL 2022. Сопоставление токенов при поиске (глава 5). <https://aclanthology.org/2022.naacl-main.272/>

[20] Bruch S., Gai S., Ingber A. An Analysis of Fusion Functions for Hybrid Retrieval. Параметры RRF и взвешенное слияние баллов (глава 6). <https://arxiv.org/abs/2210.11934>

[21] Trivedi H. et al. Interleaving Retrieval with Chain-of-Thought Reasoning for Knowledge-Intensive Multi-Step Questions. ACL 2023. Поиск по мере появления новых сведений (глава 13). <https://aclanthology.org/2023.acl-long.557/>

[22] Zhang M., Tang Y. и команда PageIndex. PageIndex: Next-Generation Vectorless, Reasoning-based RAG. Дерево разделов для навигации по документу (глава 13). <https://github.com/VectifyAI/PageIndex>

[23] Edge D. et al. From Local to Global: A Graph RAG Approach to Query-Focused Summarization. Сводки по графу сущностей для вопросов обо всём корпусе (глава 13). <https://arxiv.org/abs/2404.16130>

[24] Karpathy A. LLM Wiki. Практическая заметка об обновляемой вики поверх документов (глава 13). <https://gist.github.com/karpathy/442a6bf555914893e9891c11519de94f>

[25] Gao L. et al. Precise Zero-Shot Dense Retrieval without Relevance Labels. ACL 2023. Поиск через эмбеддинг гипотетического документа (глава 6). <https://aclanthology.org/2023.acl-long.99/>

[26] Wang L., Yang N., Wei F. Query2doc: Query Expansion with Large Language Models. EMNLP 2023. Расширение запроса гипотетическим текстом (глава 6). <https://aclanthology.org/2023.emnlp-main.585/>

[27] Günther M. et al. Late Chunking: Contextual Chunk Embeddings Using Long-Context Embedding Models. Контекстные векторы токенов и усреднение по фрагментам (главы 3 и 22). <https://arxiv.org/abs/2409.04701>

[28] Chen J. et al. [M3-Embedding](https://arxiv.org/abs/2402.03216). Плотное представление текста и другие способы поиска в одной модели (глава 5).

[29] Gao T. et al. [Enabling Large Language Models to Generate Text with Citations](https://arxiv.org/abs/2305.14627). Полнота подтверждения и вклад каждой ссылки (глава 8).

[30] Anantha R. et al. [Open-Domain Question Answering Goes Conversational via Question Rewriting](https://aclanthology.org/2021.naacl-main.44/). Оценка этапов ответа в диалоге (глава 13).

[31] Tesseract. [Improving the quality of the output](https://tesseract-ocr.github.io/tessdoc/ImproveQuality.html). Варианты разметки и подготовка изображений (глава 14).

[32] Tesseract. [Command Line Usage](https://tesseract-ocr.github.io/tessdoc/Command-Line-Usage.html). Поля TSV, уровни и координаты (глава 14).

[33] Auer C. et al. [Docling Technical Report](https://arxiv.org/abs/2408.09869). Восстановление структуры документа и таблиц (глава 14).

[34] Illuin Technology. [ColPali](https://github.com/illuin-tech/colpali). Программная реализация сопоставления запроса с изображением страницы (глава 15).

[35] Dropbox. [How we brought multimedia search to Dropbox Dash](https://dropbox.tech/infrastructure/multimedia-search-dropbox-dash-evolution). Затраты и выбор метаданных для первого этапа поиска (глава 15).

[36] Manning C. D., Raghavan P., Schütze H. [Introduction to Information Retrieval](https://nlp.stanford.edu/IR-book/pdf/irbookonlinereading.pdf). Раздел 1.2 о списках вхождений (глава 16).

[37] Clark J. H. et al. [TyDi QA](https://aclanthology.org/2020.tacl-1.30/). TACL, 2020. Вопросы на языках участников и отбор ответа в предоставленном фрагменте. В главах 16 и 31 изменена постановка задачи.

[38] [TyDiQA-GoldP](https://huggingface.co/datasets/google-research-datasets/tydiqa/tree/da78f23f9119363459acbaf46bf89426ff26c259/secondary_task). Файлы secondary_task, только русская часть. Команды подготовки и контрольные суммы находятся в лаборатории (главы 31–37).

[39] Nomic AI. [nomic-embed-text-v1.5](https://huggingface.co/nomic-ai/nomic-embed-text-v1.5). Префиксы ролей для поиска (глава 17).

[40] Thakur N. et al. [BEIR](https://arxiv.org/abs/2104.08663). Оценка переноса поиска между наборами (глава 17).

[41] Facebook Research. [Dense Passage Retriever](https://github.com/facebookresearch/DPR). Реализация DPR и формат положительных и отрицательных примеров (глава 18).

[42] Burges C. et al. [Learning to Rank using Gradient Descent](https://www.microsoft.com/en-us/research/publication/learning-to-rank-using-gradient-descent/). Парная постановка обучения (глава 18).

[43] Dropbox. [Using LLMs to amplify human labeling and improve Dash search relevance](https://dropbox.tech/machine-learning/llm-human-labeling-improving-search-relevance-dropbox-dash). Проверка разметки и ограничения сигналов поведения (глава 18).

[44] [pgvector](https://github.com/pgvector/pgvector). Косинусное расстояние, точный и приближённый поиск, фильтры и итеративный обход (глава 19).

[45] PostgreSQL 17. [Using EXPLAIN](https://www.postgresql.org/docs/17/using-explain.html). Оценки планировщика и фактические измерения (глава 19).

[46] Qdrant. [Local Quickstart](https://qdrant.tech/documentation/quickstart/). Создание коллекции (глава 20).

Qdrant. [Query points](https://api.qdrant.tech/api-reference/search/query-points). Поисковый запрос к этой коллекции (продолжение [46]).

[47] Qdrant. [Filtering](https://qdrant.tech/documentation/search/filtering/). Обязательные условия и группы, фильтрация по объектам (глава 20).

[48] Qdrant. [Indexing](https://qdrant.tech/documentation/manage-data/indexing/). Индексы служебных полей (глава 20).

[49] Elasticsearch 8.17. [Cluster allocation explain](https://www.elastic.co/guide/en/elasticsearch/reference/8.17/cluster-allocation-explain.html). Причины, по которым раздел не получил узел (глава 21).

[50] Elasticsearch 8.17. [Dense vector](https://www.elastic.co/guide/en/elasticsearch/reference/8.17/dense-vector.html). Настройки индексирования и квантования (глава 21).

[51] Elasticsearch 8.17. [Bulk API](https://www.elastic.co/guide/en/elasticsearch/reference/8.17/docs-bulk.html). Построчная загрузка и ошибки записей (глава 21).

[52] Elasticsearch 8.17. [Refresh API](https://www.elastic.co/guide/en/elasticsearch/reference/8.17/indices-refresh.html). Видимость данных и цена принудительного обновления (глава 21).

[53] Elasticsearch 8.17. [k-nearest neighbor search](https://www.elastic.co/guide/en/elasticsearch/reference/8.17/knn-search.html). Кандидаты на шарде и фильтрация (глава 21).

[54] Elasticsearch 8.17. [Aliases](https://www.elastic.co/guide/en/elasticsearch/reference/8.17/aliases.html). Переключение и разбор частичных ошибок (глава 21).

[55] Google SRE. [Handling Overload](https://sre.google/sre-book/handling-overload/). Ограничение работы под нагрузкой (глава 28).

[56] Google SRE. [Monitoring Distributed Systems](https://sre.google/sre-book/monitoring-distributed-systems/). Сигналы состояния системы (глава 29).

[57] Uber. [Genie, Uber’s Gen AI On-Call Copilot](https://www.uber.com/us/en/blog/genie-ubers-gen-ai-on-call-copilot/). Обратная связь и отдельная оценка ответов (глава 29).

[58] Koehn P. [Statistical Significance Tests for Machine Translation Evaluation](https://aclanthology.org/W04-3250/). Парная повторная выборка для сравнения систем (глава 35).

[59] Google SRE Workbook. [Implementing SLOs](https://sre.google/workbook/implementing-slos/). Выбор измеримого условия работоспособности для пользователя (глава 38).

[60] Khattab O., Zaharia M. [ColBERT: Efficient and Effective Passage Search via Contextualized Late Interaction over BERT](https://arxiv.org/abs/2004.12832). Сопоставление векторов запроса и документа после независимого кодирования (глава 22).

[61] Yang Z. et al. [HotpotQA: A Dataset for Diverse, Explainable Multi-hop Question Answering](https://aclanthology.org/D18-1259/). EMNLP 2018. Опорные предложения из нескольких документов (глава 23).

[62] Microsoft Research. [GraphRAG. Local Search](https://microsoft.github.io/graphrag/query/local_search/). Выбор сущностей, связей и фрагментов исходного текста для конкретного вопроса (глава 24).

[63] Microsoft Research. [GraphRAG. Global Search](https://microsoft.github.io/graphrag/query/global_search/). Обзор по отчётам сообществ и объединение частичных ответов (глава 24).

[64] Yao S. et al. [ReAct: Synergizing Reasoning and Acting in Language Models](https://arxiv.org/abs/2210.03629). Чередование рассуждений и действий с обратной связью от среды (глава 25).

[65] Asai A. et al. [Self-RAG: Learning to Retrieve, Generate, and Critique through Self-Reflection](https://arxiv.org/abs/2310.11511). Обучение модели поиску по необходимости и оценке результата (глава 25).

[66] Fowler M. [Bitemporal History](https://martinfowler.com/articles/bitemporal-history.html). Две оси времени и исправления задним числом (глава 26).

[67] Pang R. et al. [Zanzibar: Google’s Consistent, Global Authorization System](https://research.google/pubs/zanzibar-googles-consistent-global-authorization-system/). USENIX ATC 2019. Порядок изменений содержимого и прав доступа (главы 26 и 27).

[68] W3C. [PROV-DM: The PROV Data Model](https://www.w3.org/TR/prov-dm/). Рекомендация 2013 года, раздел 5.2. Происхождение производных объектов, цитат и редакций (глава 27).

[69] Apache Kafka. [Design. Log Compaction](https://kafka.apache.org/40/design/design/). Версия 4.0. Удаление по ключу и срок хранения отметки об удалении (глава 27).

[70] [Карточка cointegrated/rubert-tiny2](https://huggingface.co/cointegrated/rubert-tiny2/tree/e8ed3b0c8bbf4fb6984c3de043bf7d2f4e5969ae). Модель для проверки нарезки и границ контекста (глава 22).
:::
