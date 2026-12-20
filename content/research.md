# Research

<!-- The Research page, in three parts.

     ## Principles   the research philosophy: one entry per capability
       ### Name | Lead line
       methods: methods it draws on, separated by ";"
       Free text below is the one-sentence description.

     ## Vision       ### Vision and ### Mission, free text each

     ## Research Areas   one entry per area, in display order
       ### Title
       id:       page anchor, e.g. research.html#video-understanding (also used by
                 "area: <id>" in publications.md); defaults to the title as a slug
       pillars:  which principles it relies on: Causal; Predictive; Reflective
       formerly: earlier anchors that should still lead here, separated by ";"
       summary:  one sentence, used on the home page area cards
       team:     people working on it; lab members are highlighted
       link / code / demo: optional buttons
       Free text below the fields is the full description. -->

## Principles

### Causal | Understand why.
methods: Causal learning; Observability; Counterfactual reasoning; Disentanglement
Tell causes from correlations, and reason about what would happen under an intervention.

### Predictive | Anticipate what happens next.
methods: World models; JEPA; Self-supervised learning; Temporal dynamics; Active perception
Learn how the world evolves, anticipate future states, and predict the consequences of actions.

### Reflective | Verify, correct, and adapt.
methods: Verification; Gated memory; Uncertainty; Continual learning; Self-correction
Evaluate one's own predictions, check them against evidence, correct errors, and update knowledge selectively.

## Vision

### Vision
To discover the computational principles that let intelligent systems perceive, understand, predict, reason, and adapt in complex, uncertain, and changing environments.

### Mission
To advance causal, predictive, and reflective intelligence through fundamental learning mechanisms, validated in visual perception, affective computing, document understanding, healthcare, and physical systems. Our research is discovery-driven rather than architecture-driven: the principles should outlast any particular generation of models.

## Research Areas

### Affective Perception
id: affective-perception
pillars: Causal; Predictive; Reflective
summary: Recognizing emotion, engagement, and pain from faces, voices, and body signals, and explaining what drives them.
Affective computing is where the group began and remains our largest body of work. We recognize emotion, engagement, facial action units, and pain from video, audio, and physiological signals, including in-the-wild challenge settings. Current work moves from recognition to understanding: what causes an affective change, how affect evolves over time, and when a prediction should be trusted.

### Video Understanding: Why and What Next
id: video-understanding
pillars: Causal; Predictive
formerly: causal-video-understanding
summary: Grounding video into events, explaining what triggered them, and anticipating what comes next.
team: **Van-Thong Huynh**
We go beyond recognizing *what* happens in a video to explaining *why*, and to anticipating what happens next. Vision-language models (VLMs) first ground raw video into a stream of textual events, actions, and expressions; large language models (LLMs) and causal frameworks then reason about the triggers that connect those events and the dynamics that carry them forward.

### Predictive and Causal Healthcare AI
id: healthcare-ai
pillars: Causal; Predictive; Reflective
formerly: causal-ai-in-healthcare
summary: ICU outcome prediction and physiological pain assessment, from leakage-free prediction toward causal analysis.
team: **Trong-Nghia Nguyen**, **Hong-Hai Nguyen**, **Thuy Thi Pham**, **Van-Thong Huynh**
We predict ICU outcomes on the MIMIC critical-care databases (MIMIC-III and MIMIC-IV): in-hospital and ICU mortality, survival, and clinical deterioration. The current phase focuses on leakage-free prediction and model explanation; causal and counterfactual analysis follows in a later phase. We also study what peripheral physiological signals reveal about pain, separating what they can detect, such as the presence of pain, from what they cannot, such as its location.

### Document Understanding and Verification
id: document-understanding
pillars: Causal; Predictive; Reflective
formerly: causal-document-intelligence
summary: Reading document structure as a graph of dependencies, and checking that it holds together.
We treat document layout and structure as a graph of dependencies between text, tables, and figures. VLMs read the structure while LLMs reason over the content, so that the system can infer how the parts relate, predict missing or damaged structure, and check a document for internal consistency.

### Physics-Grounded Perception and Digital Twins
id: physics-grounded
pillars: Causal; Predictive
formerly: physics-world-models; physics-informed-causal-ai
summary: Physical models that guide perception and answer what-if questions, from underwater imaging to battery digital twins.
We use physical models of image formation, for example how light scatters underwater, to guide image enhancement. We also build causal models of physical processes such as battery degradation and electrochemical impedance. A physical model is first fitted to the data and then used to answer counterfactual, "digital twin" questions, for example how a cell would have aged under a different charging protocol. Most current work stops at prediction; our focus is intervention.

### Reasoning and Reflection in Foundation Models
id: foundation-model-reasoning
pillars: Causal; Reflective
formerly: foundations-of-causal-llms-and-neuro-symbolic-ai
summary: Do models infer cause and effect, or recall it? Checking and correcting what LLMs and VLMs claim.
We test where LLMs and VLMs reason about cause and effect and where they only reproduce causal-sounding text, and we pair them with symbolic tools that perform the inference the model cannot. We also study how a model can check its answers against evidence and correct them. One question runs through this work: does the model infer cause and effect, or recall it?

### Embodied Perception and Robot Learning
id: robot-learning
pillars: Causal; Predictive; Reflective
summary: A new direction: robots that perceive a scene, predict what their actions will change, and recover when they are wrong.
Here all three principles meet in a physical system. A robot has to perceive its surroundings, understand the physical causes behind what it sees, predict what each action will change through action-conditioned world models, and notice and recover from its own failures by updating what it remembers. We see this as the natural test bed for causal, predictive, and reflective intelligence beyond the screen.
