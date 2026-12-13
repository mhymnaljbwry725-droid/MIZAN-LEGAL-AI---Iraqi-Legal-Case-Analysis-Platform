/**
 * أوامر (قواعد) التحليل لكل نوع قضية — مأخوذة حرفياً من الملفات الأصلية في جذر المستودع
 * (Go, Go 2, Go3, Go5, Go6, G4). لا تُعدَّل القواعد هنا؛ عدّل الملف الأصلي ثم أعد التوليد.
 */
export const RULESETS = {
  civil: {
    label: "القضايا المدنية",
    source: "Go",
    data: {
      "ruleset_metadata": {
        "case_type": "civil",
        "jurisdiction": "Republic of Iraq",
        "version": "1.0.0",
        "effective_date": "2026-12-13",
        "applicable_laws": [
          "القانون المدني العراقي رقم 40 لسنة 1951 المعدل",
          "قانون المرافعات المدنية رقم 83 لسنة 1969 المعدل",
          "قانون الإثبات رقم 107 لسنة 1979 المعدل",
          "قانون الرسوم العدلية رقم 114 لسنة 1981 المعدل"
        ]
      },
      "execution_pipeline": [
        {
          "stage": 1,
          "stage_name": "الفحص الشكلي والاختصاص والمدد (إلزامي قبل الموضوع)",
          "rules": [
            {
              "rule_id": "CIV-PROC-001",
              "title": "الاختصاص الوظيفي والنوعي",
              "check_instruction": "تحقق من أن النزاع يدخل ضمن ولاية محكمة البداءة (قيمة الدعوى، عقار، دين، تعويض) وليس من اختصاص محكمة العمل أو الأحوال الشخصية أو القضاء الإداري أو محكمة المواد الشخصية.",
              "required_fields": [
                "court_type",
                "subject",
                "claim_amount"
              ],
              "severity_if_missing_or_flagged": "high",
              "legal_hint": "الاختصاص الوظيفي والنوعي من النظام العام وتقضي به المحكمة من تلقاء نفسها (م 77 مرافعات)."
            },
            {
              "rule_id": "CIV-PROC-002",
              "title": "الاختصاص المكاني",
              "check_instruction": "طابق محل إقامة المدعى عليه أو موقع العقار أو مكان إبرام/تنفيذ العقد مع المحكمة المرفوعة أمامها الدعوى.",
              "required_fields": [
                "governorate",
                "defendant_address",
                "property_location"
              ],
              "severity_if_missing_or_flagged": "medium",
              "legal_hint": "الاختصاص المكاني ليس من النظام العام ويجب الدفع به قبل الدخول في أساس الدعوى (م 74 مرافعات)."
            },
            {
              "rule_id": "CIV-PROC-003",
              "title": "الخصومة والصفة والأهلية",
              "check_instruction": "تحقق من صفة المدعي والمدعى عليه. إذا كان المدعى عليه جهة حكومية، تحقق من توجيه الخصومة للوزير أو رئيس الدائرة غير المرتبطة بوزارة إضافة لوظيفته. تحقق من وجود وكالة مصدقة إذا رُفعت الدعوى بواسطة محامٍ.",
              "required_fields": [
                "plaintiff_capacity",
                "defendant_capacity",
                "power_of_attorney_doc"
              ],
              "severity_if_missing_or_flagged": "high",
              "legal_hint": "يشترط لصحة الدعوى أن يكون كل من طرفيها متمتعاً بالأهلية وتوجه الخصومة للخصم الحقيقي (م 3 و 4 مرافعات)."
            },
            {
              "rule_id": "CIV-PROC-004",
              "title": "بيانات عريضة الدعوى والرسم القانوني",
              "check_instruction": "تأكد من تضمن العريضة اسم المحكمة، أسماء وصفات ومحال إقامة الأطراف، موضوع الدعوى، خلاصة الوقائع والأسانيد، والطلبات المحددة، مع إشارة لدفع الرسم القانوني.",
              "required_fields": [
                "court_name",
                "parties_details",
                "claims",
                "fee_receipt"
              ],
              "severity_if_missing_or_flagged": "medium",
              "legal_hint": "تبطل عريضة الدعوى أو تُرد إذا خلت من البيانات الجوهرية ولم تُكمل خلال المدة القانونية (م 46 و 50 مرافعات)."
            },
            {
              "rule_id": "CIV-PROC-005",
              "title": "فحص التقادم والمدد القانونية",
              "check_instruction": "احسب المدة الفاصلة بين تاريخ نشوء الحق أو الاستحقاق وتاريخ إقامة الدعوى (الأصل 15 سنة، 5 سنوات للحقوق الدورية المتجددة، 3 سنوات للتعويض عن العمل غير المشروع من تاريخ العلم بالضرر والمحدث).",
              "required_fields": [
                "incident_date",
                "filing_date",
                "claim_type"
              ],
              "severity_if_missing_or_flagged": "high",
              "legal_hint": "لا تسمع الدعوى بالالتزام بعد انقضاء مدة التقادم إذا تمسك به الخصم (م 429 وما بعدها مدني عراقي)."
            }
          ]
        },
        {
          "stage": 2,
          "stage_name": "الفحص الموضوعي (تكييف العلاقة القانونية)",
          "rules": [
            {
              "rule_id": "CIV-SUB-001",
              "title": "أركان العقد والمسؤولية العقدية (إن وجد عقد)",
              "check_instruction": "استخرج العقد وحدد التزامات كل طرف، تاريخ الإخلال، وجود شرط جزائي أو إنذار عدلي سابق لإقامة الدعوى، وتطابق الطلبات مع بنود العقد.",
              "required_fields": [
                "contract_doc",
                "breach_date",
                "notary_warning"
              ],
              "severity_if_missing_or_flagged": "high",
              "legal_hint": "العقد شريعة المتعاقدين، ويشترط الإعذار لاستحقاق التعويض في الالتزامات العقدية ما لم يُنص على خلاف ذلك (م 146 و 256 مدني)."
            },
            {
              "rule_id": "CIV-SUB-002",
              "title": "أركان المسؤولية التقصيرية (في دعاوى التعويض)",
              "check_instruction": "حدد بوضوح: (1) الفعل الضار أو التعدي، (2) الضرر المادي أو الأدبي المحقق ومقداره، (3) العلاقة السببية المباشرة بين الفعل والضرر.",
              "required_fields": [
                "harmful_act",
                "damage_description",
                "causal_link"
              ],
              "severity_if_missing_or_flagged": "high",
              "legal_hint": "كل تعدٍ يصيب الغير بأي ضرر يستوجب التعويض (م 204 مدني عراقي)."
            }
          ]
        },
        {
          "stage": 3,
          "stage_name": "فحص الإثبات والتناقضات المستندية",
          "rules": [
            {
              "rule_id": "CIV-EVID-001",
              "title": "نصاب الإثبات بالكتابة مقابل الشهادة",
              "check_instruction": "تحقق من قيمة الالتزام التعاقدي المدعى به؛ في القانون العراقي لا يجوز الإثبات بالشهادة في التصرفات القانونية التي تزيد قيمتها على 5000 دينار (أو ما يعادلها قانوناً وفق التعديلات النافذة) إلا بوجود دليل كتابي أو مبدأ ثبوت بالكتابة.",
              "required_fields": [
                "claim_amount",
                "written_evidence"
              ],
              "severity_if_missing_or_flagged": "high",
              "legal_hint": "يجب التحقق من نص المادة 77 من قانون الإثبات العراقي وتعديلاتها النافذة في قاعدة التشريعات."
            },
            {
              "rule_id": "CIV-EVID-002",
              "title": "التعارض بين المستندات والوقائع",
              "check_instruction": "قارن التواريخ والمبالغ وأسماء الأطراف بين عريضة الدعوى والمرفقات (الوصولات، العقود، الإنذارات العدلية) وأشر لأي اختلاف رقمي أو زمني.",
              "required_fields": [
                "all_extracted_dates",
                "all_extracted_amounts",
                "parties_names"
              ],
              "severity_if_missing_or_flagged": "medium",
              "legal_hint": "التناقض الجوهري في المبالغ أو التواريخ يضعف حجية الدليل ويستوجب الإيضاح قبل المرافعة."
            }
          ]
        }
      ],
      "output_constraints": {
        "forbid_automatic_nullity_claim": true,
        "require_page_citation": true,
        "unverified_law_fallback": "الحالة القانونية تحتاج تحققاً بشرياً من النص النافذ في الوقائع العراقية"
      }
    },
  },
  real_estate: {
    label: "العقارات والأراضي",
    source: "Go 2",
    data: {
      "ruleset_metadata": {
        "case_type": "real_estate",
        "jurisdiction": "Republic of Iraq",
        "version": "1.0.0",
        "effective_date": "2026-12-13",
        "applicable_laws": [
          "قانون التسجيل العقاري العراقي رقم 43 لسنة 1971 المعدل",
          "القانون المدني العراقي رقم 40 لسنة 1951 المعدل",
          "قانون المرافعات المدنية رقم 83 لسنة 1969 المعدل",
          "أحكام وقرارات التمليك والتعويض العقاري النافذة في العراق"
        ]
      },
      "execution_pipeline": [
        {
          "stage": 1,
          "stage_name": "الفحص الشكلي والاختصاص والمدد (إلزامي قبل الموضوع)",
          "rules": [
            {
              "rule_id": "RE-PROC-001",
              "title": "الاختصاص النوعي والمكاني لمحكمة البداءة",
              "check_instruction": "تحقق من أن الدعوى منظورة أمام محكمة البداءة المختصة مكانياً بموقع العقار (المقاطعة / المحلة / الزقاق / الدار)، وأنها لا تخرج إلى جهة أخرى كمحكمة القضاء الإداري عند الطعن بقرار إداري بحت.",
              "required_fields": [
                "governorate",
                "court_name",
                "property_location"
              ],
              "severity_if_missing_or_flagged": "high",
              "legal_hint": "الاختصاص المكاني في الدعاوى العينية العقارية ينعقد لمحكمة موقع العقار وفق قواعد قانون المرافعات المدنية."
            },
            {
              "rule_id": "RE-PROC-002",
              "title": "الخصومة والصفة وإدخال دائرة التسجيل العقاري",
              "check_instruction": "تحقق من صفة المدعي والمدعى عليه (مالك مسجل، شاغل، وارث، مشتري). في الدعاوى المتعلقة بتصحيح أو إبطال أو تثبيت التسجيل العقاري، تحقق من توجيه الخصومة أو إدخال مديرية التسجيل العقاري المختصة حسب مقتضى الحال.",
              "required_fields": [
                "plaintiff_capacity",
                "defendant_capacity",
                "tapu_office_involved"
              ],
              "severity_if_missing_or_flagged": "high",
              "legal_hint": "يشترط لصحة الخصومة في الدعاوى العقارية استكمال أطراف العلاقة القانونية والتسجيلية ذات الصلة."
            },
            {
              "rule_id": "RE-PROC-003",
              "title": "المدد القانونية والتقادم أو سقوط الحق",
              "check_instruction": "تحقق من التواريخ الواردة في المستندات (تاريخ التصرف، تاريخ الإشغال، تاريخ العلم أو التبليغ) وما إذا كانت هناك مدد قانونية أو تقادم أو إجراءات سابقة مؤثرة.",
              "required_fields": [
                "incident_date",
                "filing_date"
              ],
              "severity_if_missing_or_flagged": "medium",
              "legal_hint": "تُحسب المدد وتُفحص آثار التقادم أو السقوط استناداً إلى النص القانوني النافذ وتاريخ الواقعة."
            }
          ]
        },
        {
          "stage": 2,
          "stage_name": "الفحص الموضوعي والتسجيلي للعقار",
          "rules": [
            {
              "rule_id": "RE-SUB-001",
              "title": "بيانات العقار وسند الملكية والخارطة",
              "check_instruction": "استخرج رقم القطعة والمقاطعة والمنطقة/المحلة والمساحة والحدود، وقارنها بين عريضة الدعوى وسند العقار أو صورة القيد أو الخارطة المرفقة.",
              "required_fields": [
                "plot_number",
                "sector_number",
                "area_sqm",
                "boundaries"
              ],
              "severity_if_missing_or_flagged": "high",
              "legal_hint": "تطابق أوصاف العقار ورقم القطعة والمقاطعة ضروري لتحديد محل النزاع ومنع التباس العقارات."
            },
            {
              "rule_id": "RE-SUB-002",
              "title": "التسلسل التسجيلي والقيود العقارية",
              "check_instruction": "تحقق من وجود إشارة حجز، رهن، حق انتفاع، ارتفاق، أو انتقال ملكية سابقة، وهل هناك عقد خارجي غير مسجل في دائرة التسجيل العقاري وما طبيعة الطلب المرتبط به.",
              "required_fields": [
                "encumbrances_or_liens",
                "external_contract_flag"
              ],
              "severity_if_missing_or_flagged": "high",
              "legal_hint": "التسجيل في دائرة التسجيل العقاري هو الأساس لنقل الملكية والحقوق العينية وفق قانون التسجيل العقاري العراقي."
            }
          ]
        },
        {
          "stage": 3,
          "stage_name": "فحص الأدلة والتناقضات العقارية",
          "rules": [
            {
              "rule_id": "RE-EVID-001",
              "title": "تعارض المستندات والبيانات الرقمية أو الوصفية",
              "check_instruction": "قارن الأسماء والمساحات والتواريخ والمبالغ بين المستندات المرفقة (سندات، مستمسكات، عقود، وصولات، كشوفات) وأشر لأي تعارض أو نقص يستوجب التحقق.",
              "required_fields": [
                "extracted_documents",
                "all_extracted_dates",
                "all_extracted_amounts"
              ],
              "severity_if_missing_or_flagged": "medium",
              "legal_hint": "أي اختلاف بين السند الرسمي والمستندات المرفقة يتطلب بيان سببه وإسناده إلى مصدر موثق."
            }
          ]
        }
      ],
      "output_constraints": {
        "forbid_automatic_nullity_claim": true,
        "require_page_citation": true,
        "unverified_law_fallback": "الحالة القانونية تحتاج تحققاً بشرياً من النص النافذ في الوقائع العراقية"
      }
    },
  },
  personal_status: {
    label: "الأحوال الشخصية",
    source: "Go3",
    data: {
      "ruleset_metadata": {
        "case_type": "personal_status",
        "jurisdiction": "Republic of Iraq",
        "version": "1.0.0",
        "effective_date": "2026-12-13",
        "applicable_laws": [
          "قانون الأحوال الشخصية العراقي رقم 188 لسنة 1959 المعدل",
          "قانون المرافعات المدنية رقم 83 لسنة 1969 المعدل",
          "قانون الإثبات رقم 107 لسنة 1979 المعدل"
        ]
      },
      "execution_pipeline": [
        {
          "stage": 1,
          "stage_name": "الفحص الشكلي والاختصاص والمدد (إلزامي قبل الموضوع)",
          "rules": [
            {
              "rule_id": "PS-PROC-001",
              "title": "اختصاص محكمة الأحوال الشخصية والاختصاص المكاني",
              "check_instruction": "تحقق من أن النزاع يندرج ضمن اختصاص محكمة الأحوال الشخصية (زواج، تفريق، نفقة، حضانة، نسب، وصاية، تركة/قسمة شرعية)، وطابق محل إقامة المدعى عليه أو محل الزوجية وفق القواعد المقررة.",
              "required_fields": [
                "court_name",
                "governorate",
                "claim_subtype"
              ],
              "severity_if_missing_or_flagged": "high",
              "legal_hint": "تختص محاكم الأحوال الشخصية بنظر مسائل الأحوال الشخصية وفق قانون الأحوال الشخصية وقانون المرافعات المدنية."
            },
            {
              "rule_id": "PS-PROC-002",
              "title": "الخصومة والأهلية والوكالة الخاصة",
              "check_instruction": "تحقق من صفة وأهلية الأطراف؛ وفي دعاوى الطلاق أو التفريق أو ما يقتضي تفويضاً خاصاً، تحقق من وجود وكالة تتضمن الصلاحية الخاصة المطلوبة إن وُكل محامٍ.",
              "required_fields": [
                "plaintiff_capacity",
                "defendant_capacity",
                "special_poa_check"
              ],
              "severity_if_missing_or_flagged": "high",
              "legal_hint": "تستلزم بعض إجراءات ودعاوى الأحوال الشخصية وكالة خاصة صريحة أو تحققاً مباشراً من صفة الأطراف."
            },
            {
              "rule_id": "PS-PROC-003",
              "title": "المدد القانونية ومواعيد الطعن والتبليغ",
              "check_instruction": "تحقق من تواريخ التبليغ أو صدور القرارات أو الأحكام ذات الصلة وحساب المدد القانونية للطعن أو المراجعة مع تنبيه المستخدم للتحقق من صحة التبليغ.",
              "required_fields": [
                "notification_date",
                "filing_date"
              ],
              "severity_if_missing_or_flagged": "high",
              "legal_hint": "تُراعى المدد المحددة قانوناً للطعن في قرارات وأحكام الأحوال الشخصية من تاريخ التبليغ الصحيح."
            }
          ]
        },
        {
          "stage": 2,
          "stage_name": "الفحص الموضوعي بحسب نوع الطلب",
          "rules": [
            {
              "rule_id": "PS-SUB-001",
              "title": "إثبات العلاقة الزوجية أو الأسرية والمستندات المؤيدة",
              "check_instruction": "تحقق من وجود عقد الزواج المصدق أو حجة الزواج أو قيد النفوس أو المستندات المثبتة للقرابة أو النسب أو الوفاة بحسب موضوع الدعوى.",
              "required_fields": [
                "marriage_or_family_proof",
                "claim_subtype"
              ],
              "severity_if_missing_or_flagged": "high",
              "legal_hint": "تُثبت العلاقة الزوجية والوقائع المتصلة بالأحوال الشخصية بالوثائق الرسمية والأدلة المعتبرة قانوناً."
            },
            {
              "rule_id": "PS-SUB-002",
              "title": "عناصر الطلب الموضوعي (نفقة، حضانة، تفريق، تركة)",
              "check_instruction": "حدد نوع الطلب بدقة، واستخرج الوقائع المتعلقة به (مثل: تاريخ بدء النفقة أو ترك مسكن الزوجية، عمر المحضون ومصلحته، سبب التفريق، أو عناصر التركة والورثة).",
              "required_fields": [
                "claim_subtype",
                "key_dates",
                "dependents_or_heirs_info"
              ],
              "severity_if_missing_or_flagged": "medium",
              "legal_hint": "تختلف شروط وأحكام كل طلب في قانون الأحوال الشخصية العراقي بحسب طبيعته ووقائعه."
            }
          ]
        },
        {
          "stage": 3,
          "stage_name": "فحص الأدلة والتناقضات",
          "rules": [
            {
              "rule_id": "PS-EVID-001",
              "title": "تطابق الأسماء والتواريخ والوقائع في المرفقات",
              "check_instruction": "قارن أسماء الأطراف والأبناء والتواريخ والوقائع بين العريضة وعقد الزواج أو المستمسكات أو القرارات المرفقة وأشر لأي اختلاف أو نقص.",
              "required_fields": [
                "parties_names",
                "all_extracted_dates",
                "extracted_documents"
              ],
              "severity_if_missing_or_flagged": "medium",
              "legal_hint": "يجب فصل الوقائع المؤيدة بمستندات واضحة عن الوقائع غير المؤيدة أو المتعارضة."
            }
          ]
        }
      ],
      "output_constraints": {
        "forbid_automatic_nullity_claim": true,
        "require_page_citation": true,
        "unverified_law_fallback": "الحالة القانونية تحتاج تحققاً بشرياً من النص النافذ في الوقائع العراقية"
      }
    },
  },
  commercial: {
    label: "القضايا التجارية",
    source: "Go5",
    data: {
      "ruleset_metadata": {
        "case_type": "commercial",
        "jurisdiction": "Republic of Iraq",
        "version": "1.0.0",
        "effective_date": "2026-12-13",
        "applicable_laws": [
          "قانون التجارة العراقي رقم 30 لسنة 1984 المعدل",
          "قانون الشركات العراقي رقم 21 لسنة 1997 المعدل",
          "قانون المرافعات المدنية رقم 83 لسنة 1969 المعدل",
          "قانون الإثبات رقم 107 لسنة 1979 المعدل"
        ]
      },
      "execution_pipeline": [
        {
          "stage": 1,
          "stage_name": "الفحص الشكلي والاختصاص والمدد (إلزامي قبل الموضوع)",
          "rules": [
            {
              "rule_id": "COM-PROC-001",
              "title": "الاختصاص النوعي والمكاني التجاري",
              "check_instruction": "تحقق من طبيعة النزاع التجاري واختصاص المحكمة المختصة بنظر الدعاوى التجارية والمحافظة أو الشرط الاتفاقي للاختصاص إن وُجد.",
              "required_fields": [
                "court_name",
                "governorate",
                "commercial_subject"
              ],
              "severity_if_missing_or_flagged": "high",
              "legal_hint": "يُراعى اختصاص المحكمة التجارية والاختصاص المكاني أو الاتفاقي وفق القواعد النافذة."
            },
            {
              "rule_id": "COM-PROC-002",
              "title": "صفة التاجر أو الشركة والتمثيل القانوني",
              "check_instruction": "تحقق من صفة الأطراف (تاجر، شركة، مفوض، مدير مفوض، مصفٍ) ووجود ما يثبت الصفة أو التخويل القانوني للتمثيل والمقاضاة.",
              "required_fields": [
                "parties_commercial_capacity",
                "authority_or_poa_doc"
              ],
              "severity_if_missing_or_flagged": "high",
              "legal_hint": "يجب التحقق من أهلية وصلاحية من يمثل الشركة أو التاجر أمام القضاء."
            },
            {
              "rule_id": "COM-PROC-003",
              "title": "التواريخ والاستحقاق والمدد القانونية",
              "check_instruction": "استخرج تواريخ التعاقد أو تحرير الورقة التجارية أو الاستحقاق أو الامتناع عن الدفع أو التبليغ، وفحص المدد المرتبطة بالالتزام أو الطعن أو الاحتجاج.",
              "required_fields": [
                "key_commercial_dates",
                "filing_or_notification_date"
              ],
              "severity_if_missing_or_flagged": "high",
              "legal_hint": "تُفحص المدد التجارية والمدنية بحسب طبيعة الورقة أو الالتزام والنص القانوني الساري."
            }
          ]
        },
        {
          "stage": 2,
          "stage_name": "الفحص الموضوعي للعقود والحسابات والأوراق التجارية",
          "rules": [
            {
              "rule_id": "COM-SUB-001",
              "title": "الالتزامات التعاقدية أو الأوراق التجارية والمبالغ",
              "check_instruction": "حدد أساس المطالبة (عقد توريد، مقاولة، وكالة تجارية، صك، سفتجة، كمبيالة، حساب جارٍ)، واستخرج المبالغ والعملة والفوائد أو التعويضات أو الشروط المتفق عليها.",
              "required_fields": [
                "claim_basis",
                "amounts_and_currency",
                "contract_or_instrument_doc"
              ],
              "severity_if_missing_or_flagged": "high",
              "legal_hint": "تُفحص بنود الاتفاق أو بيانات الورقة التجارية والمبالغ المطالب بها بدقة دون تخمين."
            },
            {
              "rule_id": "COM-SUB-002",
              "title": "المستندات المحاسبية والتناقضات الرقمية",
              "check_instruction": "قارن الفواتير والوصولات وكشوف الحساب والعقود وعريضة الدعوى، وأشر لأي اختلاف في المبالغ أو التواريخ أو المستندات غير المرفقة.",
              "required_fields": [
                "invoices_or_ledgers",
                "all_extracted_amounts",
                "all_extracted_dates"
              ],
              "severity_if_missing_or_flagged": "medium",
              "legal_hint": "أي تعارض حسابي أو نقص في المستندات المؤيدة للمبلغ يُسجل كملاحظة تستوجب التحقق."
            }
          ]
        }
      ],
      "output_constraints": {
        "forbid_automatic_nullity_claim": true,
        "require_page_citation": true,
        "unverified_law_fallback": "الحالة القانونية تحتاج تحققاً بشرياً من النص النافذ في الوقائع العراقية"
      }
    },
  },
  criminal: {
    label: "القضايا الجزائية",
    source: "Go6",
    data: {
      "ruleset_metadata": {
        "case_type": "criminal",
        "jurisdiction": "Republic of Iraq",
        "version": "1.0.0",
        "effective_date": "2026-12-13",
        "applicable_laws": [
          "قانون العقوبات العراقي رقم 111 لسنة 1969 المعدل",
          "قانون أصول المحاكمات الجزائية رقم 23 لسنة 1971 المعدل",
          "القوانين الجزائية الخاصة النافذة في العراق"
        ]
      },
      "execution_pipeline": [
        {
          "stage": 1,
          "stage_name": "الفحص الشكلي والاختصاص والمدد (إلزامي قبل الموضوع)",
          "rules": [
            {
              "rule_id": "CRM-PROC-001",
              "title": "الاختصاص النوعي والمكاني والمرحلة الإجرائية",
              "check_instruction": "حدد نوع الجريمة ودرجتها والمرحلة الإجرائية (تحقيق، جنح، جنايات، طعن تمييزي) وتحقق من المحكمة المختصة أو جهة التحقيق والمحافظة ذات الصلة.",
              "required_fields": [
                "litigation_stage",
                "governorate",
                "court_or_investigating_body"
              ],
              "severity_if_missing_or_flagged": "high",
              "legal_hint": "تتوزع الدعاوى الجزائية بين محاكم التحقيق والجنح والجنايات وفق وصف الفعل والمرحلة الإجرائية."
            },
            {
              "rule_id": "CRM-PROC-002",
              "title": "الشكوى والصفة والتمثيل القانوني وحقوق الدفاع",
              "check_instruction": "تحقق من صفة المشتكي أو المدعي بالحق المدني والمتهم، وهل التحريك يتطلب شكوى أو إذناً خاصاً، ووضوح بيانات التوكيل أو الدفاع.",
              "required_fields": [
                "complainant_or_civil_party",
                "accused_details",
                "defense_or_poa_status"
              ],
              "severity_if_missing_or_flagged": "high",
              "legal_hint": "تُراعى قواعد تحريك الدعوى الجزائية وضمانات الدفاع وقرينة البراءة وفق قانون أصول المحاكمات الجزائية."
            },
            {
              "rule_id": "CRM-PROC-003",
              "title": "التواريخ والمدد القانونية ومواعيد الطعن",
              "check_instruction": "استخرج تاريخ وقوع الفعل وتاريخ الشكوى وتواريخ التبليغ أو صدور القرارات أو الأحكام وتحقق من مواعيد الطعن أو أي مدد إجرائية ظاهرة في الأوراق.",
              "required_fields": [
                "incident_date",
                "notification_or_ruling_date"
              ],
              "severity_if_missing_or_flagged": "high",
              "legal_hint": "تُفحص المدد والطعون الجزائية استناداً إلى النصوص النافذة وتاريخ التبليغ الفعلي."
            }
          ]
        },
        {
          "stage": 2,
          "stage_name": "الفحص الموضوعي للأركان والأدلة",
          "rules": [
            {
              "rule_id": "CRM-SUB-001",
              "title": "وصف الواقعة وأركان الجريمة بحسب النص المتحقق",
              "check_instruction": "استخرج وقائع الفعل كما وردت في الأوراق وفصلها عن التكييف القانوني، وتحقق من وضوح عناصر الواقعة والأركان المرتبطة بالنص العقابي المذكور أو المحتمل دون إصدار حكم بالإدانة أو البراءة.",
              "required_fields": [
                "incident_facts",
                "alleged_offense_description"
              ],
              "severity_if_missing_or_flagged": "high",
              "legal_hint": "لا يُعد التحليل الآلي حكماً بالإدانة أو البراءة، ويجب ربط كل ملاحظة بنص متحقق من قاعدة التشريعات."
            },
            {
              "rule_id": "CRM-SUB-002",
              "title": "الأقوال والأدلة المادية والفنية والإجراءات",
              "check_instruction": "لخّص أقوال الأطراف والشهود والأدلة أو التقارير أو الكشوفات المرفقة، وأشر إلى مواطن التناقض بين الأقوال أو النقص في الأدلة أو الإجراءات الظاهرة في المستندات.",
              "required_fields": [
                "statements_and_testimonies",
                "evidence_items"
              ],
              "severity_if_missing_or_flagged": "medium",
              "legal_hint": "تُقارن الأدلة والأقوال بموضوعية وتُحال ملاحظات الفحص إلى صفحات المستندات."
            }
          ]
        }
      ],
      "output_constraints": {
        "forbid_automatic_nullity_claim": true,
        "forbid_guilt_or_innocence_verdict": true,
        "require_page_citation": true,
        "unverified_law_fallback": "الحالة القانونية تحتاج تحققاً بشرياً من النص النافذ في الوقائع العراقية"
      }
    },
  },
  administrative: {
    label: "القضايا الإدارية",
    source: "G4",
    data: {
      "ruleset_metadata": {
        "case_type": "administrative",
        "jurisdiction": "Republic of Iraq",
        "version": "1.0.0",
        "effective_date": "2026-12-13",
        "applicable_laws": [
          "قانون مجلس الدولة العراقي رقم 65 لسنة 1979 المعدل",
          "قانون انضباط موظفي الدولة والقطاع العام رقم 14 لسنة 1991 المعدل",
          "قانون المرافعات المدنية رقم 83 لسنة 1969 المعدل"
        ]
      },
      "execution_pipeline": [
        {
          "stage": 1,
          "stage_name": "الفحص الشكلي والاختصاص والتظلم والمدد (إلزامي قبل الموضوع)",
          "rules": [
            {
              "rule_id": "ADM-PROC-001",
              "title": "الاختصاص (محكمة القضاء الإداري أو محكمة قضاء الموظفين)",
              "check_instruction": "تحقق من طبيعة النزاع وهل يدخل ضمن اختصاص محكمة القضاء الإداري (الطعن في الأوامر والقرارات الإدارية الفردية) أو محكمة قضاء الموظفين (الحقوق الناشئة عن قوانين الخدمة والانضباط) أو جهة أخرى.",
              "required_fields": [
                "court_or_tribunal_name",
                "dispute_nature",
                "administrative_order_ref"
              ],
              "severity_if_missing_or_flagged": "high",
              "legal_hint": "يُفصل بين ولاية محكمة القضاء الإداري ومحكمة قضاء الموظفين والجهات القضائية الأخرى وفق النصوص النافذة."
            },
            {
              "rule_id": "ADM-PROC-002",
              "title": "الخصومة والصفة والمصلحة في الطعن الإداري",
              "check_instruction": "تحقق من صفة ومصلحة الطاعن وتوجيه الخصومة إلى رئيس الجهة الإدارية أو الوزير المختص إضافة لوظيفته، مع بيان الأمر أو القرار الإداري المطعون فيه.",
              "required_fields": [
                "appellant_standing",
                "respondent_authority",
                "administrative_order_ref"
              ],
              "severity_if_missing_or_flagged": "high",
              "legal_hint": "يشترط لقبول الطعن الإداري توفر المصلحة والصفة وتحديد القرار الإداري وتوجيه الخصومة للجهة المختصة."
            },
            {
              "rule_id": "ADM-PROC-003",
              "title": "التظلم الإداري السابق والمدد القانونية للطعن",
              "check_instruction": "تحقق من وجود تظلم إداري سابق لدى الجهة مصدرة القرار وتاريخه، وتاريخ التبلغ أو العلم بالقرار الإداري، وتاريخ إقامة الطعن لحساب المدد القانونية مع تنبيه التحقق من التبليغ.",
              "required_fields": [
                "order_date_or_notification_date",
                "grievance_date",
                "filing_date"
              ],
              "severity_if_missing_or_flagged": "high",
              "legal_hint": "تُعد مواعيد التظلم والطعن الإداري من المسائل الحساسة التي تستوجب التحقق الدقيق من تواريخ التبليغ والنصوص النافذة."
            }
          ]
        },
        {
          "stage": 2,
          "stage_name": "الفحص الموضوعي للقرار الإداري والآثار",
          "rules": [
            {
              "rule_id": "ADM-SUB-001",
              "title": "مضمون القرار الإداري وأسبابه والآثار المترتبة",
              "check_instruction": "استخرج رقم وتاريخ ومضمون الأمر أو القرار الإداري والوقائع والأسباب الواردة فيه، وما يترتب عليه من آثار وظيفية أو مالية أو إدارية بحسب المستندات.",
              "required_fields": [
                "order_summary",
                "stated_reasons",
                "resulting_effects"
              ],
              "severity_if_missing_or_flagged": "high",
              "legal_hint": "يجب إسناد كل ملاحظة حول القرار أو أسبابه إلى المستندات المرفقة أو إدارجها كغير محسومة عند نقص الأوراق."
            },
            {
              "rule_id": "ADM-SUB-002",
              "title": "تطابق المرفقات والقرارات والكتب الرسمية",
              "check_instruction": "قارن الأرقام والتواريخ والأسماء بين الأمر الإداري وكتب التبليغ أو التظلم وعريضة الطعن وأشر لأي نقص أو تعارض.",
              "required_fields": [
                "extracted_documents",
                "all_extracted_dates"
              ],
              "severity_if_missing_or_flagged": "medium",
              "legal_hint": "عدم إرفاق القرار الإداري أو وثيقة التبليغ يُسجل كنقص مستندي يستوجب الاستكمال."
            }
          ]
        }
      ],
      "output_constraints": {
        "forbid_automatic_nullity_claim": true,
        "require_page_citation": true,
        "unverified_law_fallback": "الحالة القانونية تحتاج تحققاً بشرياً من النص النافذ في الوقائع العراقية"
      }
    },
  },
};

/** عناوين عربية لأسماء الحقول المطلوبة. */
export const FIELD_LABELS = {
  "court_type": "نوع المحكمة",
  "subject": "موضوع الدعوى",
  "claim_amount": "مبلغ المطالبة",
  "governorate": "المحافظة",
  "defendant_address": "عنوان المدعى عليه",
  "property_location": "موقع العقار",
  "plaintiff_capacity": "صفة المدعي وأهليته",
  "defendant_capacity": "صفة المدعى عليه وأهليته",
  "power_of_attorney_doc": "وكالة المحامي",
  "court_name": "اسم المحكمة",
  "parties_details": "بيانات الأطراف",
  "claims": "الطلبات",
  "fee_receipt": "وصل الرسم",
  "incident_date": "تاريخ الواقعة",
  "filing_date": "تاريخ إقامة الدعوى",
  "claim_type": "نوع المطالبة",
  "contract_doc": "العقد",
  "breach_date": "تاريخ الإخلال",
  "notary_warning": "الإنذار العدلي",
  "harmful_act": "الفعل الضار",
  "damage_description": "وصف الضرر",
  "causal_link": "العلاقة السببية",
  "written_evidence": "الدليل الكتابي",
  "all_extracted_dates": "كل التواريخ الواردة",
  "all_extracted_amounts": "كل المبالغ الواردة",
  "parties_names": "أسماء الأطراف",
  "tapu_office_involved": "إدخال دائرة التسجيل العقاري",
  "plot_number": "رقم القطعة",
  "sector_number": "رقم المقاطعة",
  "area_sqm": "المساحة (م²)",
  "boundaries": "الحدود",
  "encumbrances_or_liens": "القيود والتأمينات على العقار",
  "external_contract_flag": "عقد خارج التسجيل",
  "extracted_documents": "المستندات المرفقة",
  "claim_subtype": "نوع الطلب",
  "special_poa_check": "الوكالة الخاصة",
  "notification_date": "تاريخ التبليغ",
  "marriage_or_family_proof": "إثبات الزوجية أو القرابة",
  "key_dates": "التواريخ الأساسية",
  "dependents_or_heirs_info": "بيانات المعالين أو الورثة",
  "court_or_tribunal_name": "المحكمة أو الهيئة",
  "dispute_nature": "طبيعة النزاع",
  "administrative_order_ref": "رقم/مرجع القرار الإداري",
  "appellant_standing": "صفة الطاعن ومصلحته",
  "respondent_authority": "الجهة المطعون ضدها",
  "order_date_or_notification_date": "تاريخ القرار أو تبليغه",
  "grievance_date": "تاريخ التظلم",
  "order_summary": "ملخص القرار",
  "stated_reasons": "أسباب القرار المعلنة",
  "resulting_effects": "الآثار المترتبة",
  "commercial_subject": "موضوع النزاع التجاري",
  "parties_commercial_capacity": "الصفة التجارية للأطراف",
  "authority_or_poa_doc": "التخويل أو الوكالة",
  "key_commercial_dates": "التواريخ التجارية",
  "filing_or_notification_date": "تاريخ الإقامة أو التبليغ",
  "claim_basis": "أساس المطالبة",
  "amounts_and_currency": "المبالغ والعملة",
  "contract_or_instrument_doc": "العقد أو الورقة التجارية",
  "invoices_or_ledgers": "الفواتير وكشوف الحساب",
  "litigation_stage": "المرحلة الإجرائية",
  "court_or_investigating_body": "المحكمة أو جهة التحقيق",
  "complainant_or_civil_party": "المشتكي أو المدعي بالحق المدني",
  "accused_details": "بيانات المتهم",
  "defense_or_poa_status": "الدفاع أو الوكالة",
  "notification_or_ruling_date": "تاريخ التبليغ أو الحكم",
  "incident_facts": "وقائع الحادثة",
  "alleged_offense_description": "وصف الجريمة المدّعاة",
  "statements_and_testimonies": "الأقوال والشهادات",
  "evidence_items": "الأدلة والمضبوطات"
};
