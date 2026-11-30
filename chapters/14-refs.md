# Первоисточники {data-kicker="ПРИЛОЖЕНИЕ Б"}

::: lead
Номера в квадратных скобках в тексте ведут сюда. Для каждой работы указано, к какому месту книги она относится. Обзор Gao и соавторов [2] полезен как карта всей области: в нём собраны варианты каждого шага конвейера, которые в этой книге разобраны на одном корпусе.
:::

::: refs
[1] Lewis P. et al. Retrieval-Augmented Generation for Knowledge-Intensive NLP Tasks. NeurIPS 2020. Параметрическая и непараметрическая память, исходная схема RAG (введение, глава 1). https://arxiv.org/abs/2005.11401

[2] Gao Y. et al. Retrieval-Augmented Generation for Large Language Models: A Survey. 2023. Обзор вариантов поиска, сборки контекста и оценки. https://arxiv.org/abs/2312.10997

[3] Robertson S., Zaragoza H. The Probabilistic Relevance Framework: BM25 and Beyond. Foundations and Trends in Information Retrieval 3(4), 2009, с. 333–389. Вывод и параметры BM25 (глава 4). https://doi.org/10.1561/1500000019

[4] Karpukhin V. et al. Dense Passage Retrieval for Open-Domain Question Answering. EMNLP 2020. Два кодировщика для вопросов и фрагментов (глава 5). https://arxiv.org/abs/2004.04906

[5] Malkov Yu. A., Yashunin D. A. Efficient and Robust Approximate Nearest Neighbor Search Using Hierarchical Navigable Small World Graphs. IEEE Transactions on Pattern Analysis and Machine Intelligence 42(4), 2020, с. 824–836; препринт 2016. HNSW (глава 5). https://doi.org/10.1109/TPAMI.2018.2889473, https://arxiv.org/abs/1603.09320

[6] Cormack G. V., Clarke C. L. A., Büttcher S. Reciprocal Rank Fusion Outperforms Condorcet and Individual Rank Learning Methods. SIGIR 2009. RRF и k = 60 (глава 6). https://doi.org/10.1145/1571941.1572114

[7] Nogueira R., Cho K. Passage Re-ranking with BERT. 2019. Cross-encoder для второго этапа поиска (глава 7). https://arxiv.org/abs/1901.04085

[8] Carbonell J., Goldstein J. The Use of MMR, Diversity-Based Reranking for Reordering Documents and Producing Summaries. SIGIR 1998. Maximal Marginal Relevance (глава 7). https://doi.org/10.1145/290941.291025

[9] Liu N. F. et al. Lost in the Middle: How Language Models Use Long Contexts. Transactions of the Association for Computational Linguistics 12, 2024, с. 157–173. Зависимость от положения сведений в контексте (глава 7). https://arxiv.org/abs/2307.03172

[10] Järvelin K., Kekäläinen J. Cumulated Gain-Based Evaluation of IR Techniques. ACM Transactions on Information Systems 20(4), 2002. DCG и nDCG (глава 10). https://doi.org/10.1145/582415.582418

[11] Efron B. Bootstrap Methods: Another Look at the Jackknife. The Annals of Statistics 7(1), 1979. Bootstrap (глава 10). https://doi.org/10.1214/aos/1176344552

[12] Es S. et al. Ragas: Automated Evaluation of Retrieval Augmented Generation. EACL 2024, System Demonstrations, с. 150–158. Метрики опоры, релевантности ответа и контекста (глава 11). https://aclanthology.org/2024.eacl-demo.16/

[13] Zheng L. et al. Judging LLM-as-a-Judge with MT-Bench and Chatbot Arena. NeurIPS 2023, Datasets and Benchmarks Track. Согласие модели-судьи с людьми и её смещения (глава 11). https://arxiv.org/abs/2306.05685

[14] Cohen J. A Coefficient of Agreement for Nominal Scales. Educational and Psychological Measurement 20(1), 1960. Каппа Коэна (глава 11). https://doi.org/10.1177/001316446002000104

[15] Greshake K. et al. Not What You've Signed Up For: Compromising Real-World LLM-Integrated Applications with Indirect Prompt Injection. 2023. Инструкции внутри найденных данных (глава 12). https://arxiv.org/abs/2302.12173

[16] Утов И. Теория LLM и практика AI-лаборатории. Редакция 2026.11.09. Первая книга серии, глава о памяти и RAG. https://github.com/ilyautov/llm-manual-lab
[17] Faysse M. et al. ColPali: Efficient Document Retrieval with Vision Language Models. Поиск по изображениям страниц документа (глава 2). https://arxiv.org/abs/2407.01449

[18] Formal T. et al. SPLADE v2: Sparse Lexical and Expansion Model for Information Retrieval. Нейросетевые веса и расширение термов (глава 5). https://arxiv.org/abs/2109.10086

[19] Santhanam K. et al. ColBERTv2: Effective and Efficient Retrieval via Lightweight Late Interaction. NAACL 2022. Сопоставление токенов при поиске (глава 5). https://aclanthology.org/2022.naacl-main.272/

[20] Bruch S., Gai S., Ingber A. An Analysis of Fusion Functions for Hybrid Retrieval. Параметры RRF и взвешенное слияние баллов (глава 6). https://arxiv.org/abs/2210.11934

[21] Trivedi H. et al. Interleaving Retrieval with Chain-of-Thought Reasoning for Knowledge-Intensive Multi-Step Questions. ACL 2023. Поиск по мере появления новых сведений (глава 13). https://aclanthology.org/2023.acl-long.557/

[22] Zhang M., Tang Y. и команда PageIndex. PageIndex: Next-Generation Vectorless, Reasoning-based RAG. Дерево разделов для навигации по документу (глава 13). https://github.com/VectifyAI/PageIndex

[23] Edge D. et al. From Local to Global: A Graph RAG Approach to Query-Focused Summarization. Сводки по графу сущностей для вопросов обо всём корпусе (глава 13). https://arxiv.org/abs/2404.16130

[24] Karpathy A. LLM Wiki. Практическая заметка об обновляемой вики поверх документов (глава 13). https://gist.github.com/karpathy/442a6bf555914893e9891c11519de94f

[25] Gao L. et al. Precise Zero-Shot Dense Retrieval without Relevance Labels. ACL 2023. Поиск через эмбеддинг гипотетического документа (глава 6). https://aclanthology.org/2023.acl-long.99/

[26] Wang L., Yang N., Wei F. Query2doc: Query Expansion with Large Language Models. EMNLP 2023. Расширение запроса гипотетическим текстом (глава 6). https://aclanthology.org/2023.emnlp-main.585/

[27] Günther M. et al. Late Chunking: Contextual Chunk Embeddings Using Long-Context Embedding Models. Контекстные векторы токенов и усреднение по фрагментам (глава 3). https://arxiv.org/abs/2409.04701
:::
