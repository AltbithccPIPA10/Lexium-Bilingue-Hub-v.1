import React, { useState, useRef, useEffect } from 'react';
import { Mic, Square, Play, RotateCcw, AlertCircle, CheckCircle2, BookOpen, Volume2, History, Trash2, Plus, Image as ImageIcon, X, Pencil, Search, Users, ChartColumn, TrendingUp, GraduationCap, Building2, ChevronRight, LogOut, Globe } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { Language, t, EN_STAGES, ES_STAGES } from './translations';
import NeuroSpotClassification from './components/NeuroSpotClassification';

type AppView = 'MANAGEMENT' | 'EVALUATION';

interface SimulationResult {
  commonWords: number;
  complexWords: number;
  childrenStory: number;
  classification: string;
}

interface Student {
  id: string;
  name: string;
  score?: number; // 0 to 100 for VAAR calculation
  indicators: {
    BF: boolean;
    NEE: boolean;
    PPI: boolean;
    BA: boolean;
  };
  simulations?: {
    s1?: SimulationResult;
    s2?: SimulationResult;
    s3?: SimulationResult;
    s4?: SimulationResult;
  };
}

interface ClassRoom {
  id: string;
  name: string;
  students: Student[];
  vaarAlert?: boolean;
}

interface WordAnalysis {
  palavra_referencia: string | null;
  palavra_lida_transcrita: string | null;
  status: 'correta' | 'mal_pronunciada' | 'substituida' | 'omitida' | 'inserida';
  detalhes_erro: string | null;
  confianca_transcricao: number | null;
  inicio_audio_ms: number | null;
  fim_audio_ms: number | null;
}

interface EvaluationResult {
  texto_de_referencia_utilizado: string;
  transcricao_completa: string;
  analise_por_palavra: WordAnalysis[];
  resumo_erros: {
    total_palavras_referencia: number;
    total_palavras_lidas_corretas: number;
    total_erros: number;
    erros_por_tipo: {
      mal_pronunciada: number;
      substituida: number;
      omitida: number;
      inserida: number;
    };
  };
}

interface NeuroSpotMatch {
  palavra: string;
  confianca: number;
  timestamp_inicio_ms?: number;
  timestamp_fim_ms?: number;
}

interface NeuroSpotResult {
  palavras_alvo_esperadas: string[];
  palavras_reconhecidas: NeuroSpotMatch[];
  resumo_deteccao: {
    total_palavras_alvo_esperadas: number;
    total_palavras_detectadas_com_sucesso: number;
    palavras_detectadas_por_tipo: Record<string, number>;
  };
  observacoes_adicionais: string;
}

interface Stage {
  id: string;
  name: string;
  description: string;
  defaultText: string;
}

const STAGES: Stage[] = [
  { 
    id: 'common', 
    name: 'Common Words', 
    description: 'Basic vocabulary and high-frequency words.',
    defaultText: 'The sky is blue and the sun is bright.'
  },
  { 
    id: 'complex', 
    name: 'Complex Words', 
    description: 'Advanced vocabulary and multi-syllabic words.',
    defaultText: 'Extraordinary circumstances require immediate attention and sophisticated solutions.'
  },
  { 
    id: 'story', 
    name: 'Children\'s Story', 
    description: 'Connected text and narrative flow.',
    defaultText: 'Once upon a time, there was a small cat who loved to climb fences and chase butterflies in the garden.'
  }
];

interface NeuroTarget {
  id: string;
  word: string;
  wordEn: string;
  wordEs: string;
  emoji?: string;
  imageUrl?: string;
  isCustom?: boolean;
}

const NEUROSPOT_PREDEFINED: NeuroTarget[] = [
  { id: '1', word: 'carro', wordEn: 'car', wordEs: 'auto', emoji: '🚗' },
  { id: '2', word: 'bola', wordEn: 'ball', wordEs: 'bola', emoji: '⚽' },
  { id: '3', word: 'pipa', wordEn: 'kite', wordEs: 'cometa', emoji: '🪁' },
  { id: '4', word: 'ferramenta', wordEn: 'tool', wordEs: 'herramienta', emoji: '🛠️' },
  { id: '5', word: 'casa', wordEn: 'house', wordEs: 'casa', emoji: '🏠' },
  { id: '6', word: 'árvore', wordEn: 'tree', wordEs: 'árbol', emoji: '🌳' },
  { id: '7', word: 'gato', wordEn: 'cat', wordEs: 'gato', emoji: '🐱' },
  { id: '8', word: 'cachorro', wordEn: 'dog', wordEs: 'perro', emoji: '🐶' }
];

const getTargetWord = (target: NeuroTarget, lang: Language): string => {
  if (target.isCustom) {
    return target.word;
  }
  if (lang === 'en') return target.wordEn;
  if (lang === 'es') return target.wordEs;
  return target.word;
};

export default function App() {
  const [appView, setAppView] = useState<AppView>('MANAGEMENT');
  const [managementTab, setManagementTab] = useState<'TURMAS' | 'EVOLUTION'>('TURMAS');
  const [schoolName, setSchoolName] = useState('Trails School Bilingue');
  const [isEditingSchoolName, setIsEditingSchoolName] = useState(false);
  const [editingClassId, setEditingClassId] = useState<string | null>(null);
  const [selectedEvolutionClassId, setSelectedEvolutionClassId] = useState<string | null>(null);
  const [currentSimCycle, setCurrentSimCycle] = useState<1 | 2 | 3 | 4>(1);
  const [searchTerm, setSearchTerm] = useState('');
  const [isAddingClass, setIsAddingClass] = useState(false);
  const [newClassName, setNewClassName] = useState('');
  
  const [classes, setClasses] = useState<ClassRoom[]>([
    {
      id: '1',
      name: '2° ANO A',
      students: [
        { 
          id: '101', 
          name: 'ALANA BONAFE DE JESUS', 
          score: 85, 
          indicators: { BF: false, NEE: false, PPI: false, BA: true }, 
          simulations: { 
            s1: { commonWords: 95, complexWords: 88, childrenStory: 92, classification: 'FLUENT' },
            s2: { commonWords: 90, complexWords: 0, childrenStory: 0, classification: 'NÃO AVALIADO' }
          } 
        },
        { 
          id: '102', 
          name: 'ANNA BEATRIZ SILVESTRE LAURENTINO', 
          score: 90, 
          indicators: { BF: false, NEE: false, PPI: false, BA: true }, 
          simulations: { 
            s1: { commonWords: 45, complexWords: 30, childrenStory: 25, classification: 'EMERGENT' }
          } 
        },
        { 
          id: '103', 
          name: 'ANTHONY WESLEY SANTANA', 
          score: 40, 
          indicators: { BF: false, NEE: false, PPI: true, BA: false }, 
          simulations: { 
            s1: { commonWords: 75, complexWords: 60, childrenStory: 65, classification: 'TRANSITIONAL' }
          } 
        },
        { 
          id: '104', 
          name: 'BRENO DE ALMEIDA RODRIGUES', 
          score: 45, 
          indicators: { BF: false, NEE: false, PPI: true, BA: false }, 
          simulations: { 
            s1: { commonWords: 40, complexWords: 35, childrenStory: 30, classification: 'EMERGENT' }
          } 
        },
        { 
          id: '105', 
          name: 'BRYAN VIANA CLOSER', 
          score: 88, 
          indicators: { BF: false, NEE: false, PPI: false, BA: true }, 
          simulations: { 
            s1: { commonWords: 50, complexWords: 40, childrenStory: 45, classification: 'EMERGENT' }
          } 
        },
        { 
          id: '106', 
          name: 'DAVI LUIZ FREITAS NARCISO', 
          score: 30, 
          indicators: { BF: true, NEE: false, PPI: true, BA: false }, 
          simulations: { 
            s1: { commonWords: 0, complexWords: 0, childrenStory: 0, classification: 'NÃO AVALIADO' }
          } 
        },
        { 
          id: '107', 
          name: 'DIEGO RAFAEL GOMES DA SILVA', 
          score: 70, 
          indicators: { BF: true, NEE: true, PPI: false, BA: false }, 
          simulations: { 
            s1: { commonWords: 80, complexWords: 70, childrenStory: 75, classification: 'TRANSITIONAL' }
          } 
        },
        { 
          id: '108', 
          name: 'ELISA SOARES', 
          score: 35, 
          indicators: { BF: true, NEE: false, PPI: true, BA: false }, 
          simulations: { 
            s1: { commonWords: 15, complexWords: 10, childrenStory: 5, classification: 'PRE-READER' }
          } 
        },
      ]
    },
    {
      id: '2',
      name: '2° ANO B',
      students: [
        { id: '201', name: 'ALICIA MANUELA DE ALMEIDA LIMA', score: 75, indicators: { BF: false, NEE: false, PPI: false, BA: false }, simulations: { s1: { commonWords: 85, complexWords: 80, childrenStory: 82, classification: 'FLUENT' } } },
        { id: '202', name: 'ALLANA TRINDADE DE CAMPOS', score: 80, indicators: { BF: false, NEE: false, PPI: false, BA: false }, simulations: { s1: { commonWords: 90, complexWords: 85, childrenStory: 88, classification: 'FLUENT' } } },
        { id: '203', name: 'ANA BEATRIZ NASCIMENTO DE SOUZA', score: 78, indicators: { BF: false, NEE: false, PPI: false, BA: false }, simulations: { s1: { commonWords: 82, complexWords: 78, childrenStory: 80, classification: 'FLUENT' } } },
      ]
    }
  ]);

  const [selectedStudent, setSelectedStudent] = useState<Student | null>(null);
  const [deletingId, setDeletingId] = useState<{ type: 'CLASS' | 'STUDENT', id: string, parentId?: string } | null>(null);
  const [editingStudentId, setEditingStudentId] = useState<string | null>(null);
  const [addingToClassId, setAddingToClassId] = useState<string | null>(null);
  const [newStudentName, setNewStudentName] = useState('');
  const [showVAARAnnouncement, setShowVAARAlert] = useState<{ className: string } | null>(null);
  const [appModule, setAppModule] = useState<'LIRA' | 'NEUROSPOT'>('LIRA');
  const [currentStageIndex, setCurrentStageIndex] = useState(0);
  const [stageResults, setStageResults] = useState<(EvaluationResult | null)[]>([null, null, null]);
  const [neuroSpotResult, setNeuroSpotResult] = useState<NeuroSpotResult | null>(null);
  const [customTargets, setCustomTargets] = useState<NeuroTarget[]>([]);
  const [neuroSpotTargets, setNeuroSpotTargets] = useState<string[]>(['1', '2', '3']);
  const [gradeLevel, setGradeLevel] = useState<number>(1);
  const [isRecording, setIsRecording] = useState(false);
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);

  // Authentication and Translation states
  const [selectedLanguage, setSelectedLanguage] = useState<Language>('en');
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [showLanguageSelector, setShowLanguageSelector] = useState(false);
  const [pendingLanguageChange, setPendingLanguageChange] = useState<Language | null>(null);

  // Local state for login fields
  const [loginUser, setLoginUser] = useState('');
  const [loginPass, setLoginPass] = useState('');
  const [loginError, setLoginError] = useState('');

  // Dynamic stages based on active language selection
  const stages = selectedLanguage === 'es' ? ES_STAGES : EN_STAGES;

  const [referenceText, setReferenceText] = useState(stages[0].defaultText);
  const [isEvaluating, setIsEvaluating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [timer, setTimer] = useState(0);
  const [showFinalResult, setShowFinalResult] = useState(false);
  const [newTargetWord, setNewTargetWord] = useState('');
  const [newTargetImage, setNewTargetImage] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  const currentStage = stages[currentStageIndex];

  // Dynamically update default text when active stage or language changes
  useEffect(() => {
    setReferenceText(currentStage.defaultText);
  }, [selectedLanguage, currentStageIndex, currentStage]);

  useEffect(() => {
    if (isRecording) {
      timerRef.current = setInterval(() => {
        setTimer((prev) => prev + 1);
      }, 1000);
    } else {
      if (timerRef.current) clearInterval(timerRef.current);
      setTimer(0);
    }
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [isRecording]);

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mediaRecorder = new MediaRecorder(stream);
      mediaRecorderRef.current = mediaRecorder;
      audioChunksRef.current = [];

      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      mediaRecorder.onstop = () => {
        const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/wav' });
        setAudioBlob(audioBlob);
        setAudioUrl(URL.createObjectURL(audioBlob));
      };

      mediaRecorder.start();
      setIsRecording(true);
      setError(null);
    } catch (err) {
      console.error('Error accessing microphone:', err);
      setError('Microphone access denied or not available.');
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
      mediaRecorderRef.current.stream.getTracks().forEach(track => track.stop());
    }
  };

  const resetRecording = () => {
    setAudioBlob(null);
    setAudioUrl(null);
    setTimer(0);
    setError(null);
  };

  const evaluateReading = async () => {
    if (!audioBlob || !referenceText) return;

    setIsEvaluating(true);
    setError(null);

    try {
      const reader = new FileReader();
      reader.readAsDataURL(audioBlob);
      reader.onloadend = async () => {
        const base64Audio = (reader.result as string).split(',')[1];
        
        try {
          const response = await fetch('/api/evaluate', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              referenceText,
              base64Audio,
              mimeType: audioBlob.type || 'audio/wav',
              language: selectedLanguage,
            }),
          });

          const contentType = response.headers.get('content-type');
          if (!contentType || !contentType.includes('application/json')) {
            const text = await response.text();
            console.error('Non-JSON response received:', text.substring(0, 200));
            throw new Error(`Server returned non-JSON response (${response.status}). The server might be misconfigured or crashing.`);
          }

          if (!response.ok) {
            const errorData = await response.json();
            throw new Error(errorData.error || `Server error: ${response.status}`);
          }

          const evaluation = await response.json();
          
          if (evaluation.error || !evaluation.resumo_erros) {
            throw new Error(evaluation.error || evaluation.message || "Formato de resposta inválido da AI.");
          }

          const newResults = [...stageResults];
          newResults[currentStageIndex] = evaluation;
          setStageResults(newResults);
          
          // Reset recording for next possible stage
          setAudioBlob(null);
          setAudioUrl(null);
          
        } catch (err: any) {
          console.error('API Error:', err);
          setError(err.message || 'AI evaluation failed.');
        } finally {
          setIsEvaluating(false);
        }
      };
    } catch (err: any) {
      console.error('Error:', err);
      setError(err.message || 'An error occurred during evaluation.');
      setIsEvaluating(false);
    }
  };

  const evaluateNeuroSpot = async () => {
    if (!audioBlob || neuroSpotTargets.length === 0) return;

    setIsEvaluating(true);
    setError(null);

    const translatedTargetWords = neuroSpotTargets.map(id => {
      const t = allAvailableTargets.find(item => item.id === id);
      return t ? getTargetWord(t, selectedLanguage) : '';
    }).filter(Boolean);

    try {
      const reader = new FileReader();
      reader.readAsDataURL(audioBlob);
      reader.onloadend = async () => {
        const base64Audio = (reader.result as string).split(',')[1];
        
        try {
          const response = await fetch('/api/evaluate-neurospot', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              targetWords: translatedTargetWords,
              base64Audio,
              mimeType: audioBlob.type || 'audio/wav',
              language: selectedLanguage,
            }),
          });

          const contentType = response.headers.get('content-type');
          if (!contentType || !contentType.includes('application/json')) {
            const text = await response.text();
            console.error('Non-JSON response received:', text.substring(0, 200));
            throw new Error(`Server returned non-JSON response (${response.status}). The server might be misconfigured or crashing.`);
          }

          if (!response.ok) {
            const errorData = await response.json();
            throw new Error(errorData.error || `Server error: ${response.status}`);
          }

          const result = await response.json();
          
          if (result.error || !result.palavras_reconhecidas) {
            throw new Error(result.error || result.message || "Formato de resposta NeuroSpot inválido.");
          }

          setNeuroSpotResult(result);
          
          setAudioBlob(null);
          setAudioUrl(null);
          
        } catch (err: any) {
          console.error('NeuroSpot API Error:', err);
          setError(err.message || 'NeuroSpot evaluation failed.');
        } finally {
          setIsEvaluating(false);
        }
      };
    } catch (err: any) {
      console.error('Error:', err);
      setError(err.message || 'An error occurred during NeuroSpot analysis.');
      setIsEvaluating(false);
    }
  };

  const handleNextStage = () => {
    if (currentStageIndex < stages.length - 1) {
      setCurrentStageIndex(currentStageIndex + 1);
    } else {
      setShowFinalResult(true);
    }
  };

  const handlePreviousStage = () => {
    if (currentStageIndex > 0) {
      setCurrentStageIndex(currentStageIndex - 1);
      setShowFinalResult(false);
    }
  };

  const resetAll = () => {
    setCurrentStageIndex(0);
    setStageResults([null, null, null]);
    setShowFinalResult(false);
    setAudioBlob(null);
    setAudioUrl(null);
    setError(null);
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setNewTargetImage(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const addCustomTarget = () => {
    if (!newTargetWord || !newTargetImage) return;
    
    const cleanWord = newTargetWord.toLowerCase().trim();
    const newTarget: NeuroTarget = {
      id: Date.now().toString(),
      word: cleanWord,
      wordEn: cleanWord,
      wordEs: cleanWord,
      imageUrl: newTargetImage,
      isCustom: true
    };
    
    setCustomTargets([...customTargets, newTarget]);
    setNewTargetWord('');
    setNewTargetImage(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const removeCustomTarget = (id: string) => {
    const targetToRemove = customTargets.find(t => t.id === id);
    if (targetToRemove) {
      setNeuroSpotTargets(prev => prev.filter(targetId => targetId !== targetToRemove.id));
      setCustomTargets(prev => prev.filter(t => t.id !== id));
    }
  };

  const saveEvaluationResult = () => {
    if (!selectedStudent || !stageResults.every(r => r !== null)) return;

    const classification = calculateFinalClassification();
    
    // Calculate percentages for each stage
    const commonWords = Math.round((stageResults[0]!.resumo_erros.total_palavras_lidas_corretas / stageResults[0]!.resumo_erros.total_palavras_referencia) * 100);
    const complexWords = Math.round((stageResults[1]!.resumo_erros.total_palavras_lidas_corretas / stageResults[1]!.resumo_erros.total_palavras_referencia) * 100);
    const childrenStory = Math.round((stageResults[2]!.resumo_erros.total_palavras_lidas_corretas / stageResults[2]!.resumo_erros.total_palavras_referencia) * 100);

    const simulationResult: SimulationResult = {
      commonWords,
      complexWords,
      childrenStory,
      classification
    };

    setClasses(prev => prev.map(cls => ({
      ...cls,
      students: cls.students.map(s => {
        if (s.id === selectedStudent.id) {
          return {
            ...s,
            simulations: {
              ...(s.simulations || {}),
              [`s${currentSimCycle}`]: simulationResult
            }
          };
        }
        return s;
      })
    })));

    setAppView('MANAGEMENT');
    resetAll();
  };

  const addNewClass = () => {
    if (!newClassName.trim()) return;
    const newClass: ClassRoom = {
      id: Math.random().toString(36).substr(2, 9),
      name: newClassName.toUpperCase(),
      students: []
    };
    setClasses(prev => [newClass, ...prev]);
    setNewClassName('');
    setIsAddingClass(false);
  };

  const deleteClass = (id: string) => {
    setClasses(prev => prev.filter(c => c.id !== id));
    setDeletingId(null);
  };

  const deleteStudent = (classId: string, studentId: string) => {
    setClasses(prev => prev.map(c => {
      if (c.id === classId) {
        return { ...c, students: c.students.filter(s => s.id !== studentId) };
      }
      return c;
    }));
    setDeletingId(null);
  };

  const startAddStudent = (classId: string) => {
    setAddingToClassId(classId);
    setNewStudentName('');
  };

  const confirmAddStudent = (classId: string) => {
    if (!newStudentName.trim()) {
      setAddingToClassId(null);
      return;
    }
    const newStudent: Student = {
      id: Date.now().toString(),
      name: newStudentName.toUpperCase().trim(),
      indicators: { BF: false, NEE: false, PPI: false, BA: false },
      score: Math.floor(Math.random() * 100)
    };
    setClasses(prev => prev.map(c => {
      if (c.id === classId) {
        return { ...c, students: [...c.students, newStudent] };
      }
      return c;
    }));
    setAddingToClassId(null);
    setNewStudentName('');
  };

  const updateStudentName = (classId: string, studentId: string, newName: string) => {
    setClasses(prev => prev.map(c => {
      if (c.id === classId) {
        return {
          ...c,
          students: c.students.map(s => s.id === studentId ? { ...s, name: newName.toUpperCase() } : s)
        };
      }
      return c;
    }));
    setEditingStudentId(null);
  };

  const toggleIndicator = (classId: string, studentId: string, indicator: keyof Student['indicators']) => {
    setClasses(prev => prev.map(c => {
      if (c.id === classId) {
        return {
          ...c,
          students: c.students.map(s => s.id === studentId ? { 
            ...s, 
            indicators: { ...s.indicators, [indicator]: !s.indicators[indicator] } 
          } : s)
        };
      }
      return c;
    }));
  };

  const triggerVAARAlert = (className: string) => {
    setShowVAARAlert({ className });
    setTimeout(() => {
      setShowVAARAlert(null);
    }, 4000);
  };

  const generateClassReport = (cls: ClassRoom) => {
    const doc = new jsPDF('l', 'mm', 'a4');
    const simKey = `s${currentSimCycle}` as keyof NonNullable<Student['simulations']>;
    
    // Institutional Header
    const addHeader = (pdf: jsPDF) => {
      // Background for header
      pdf.setFillColor(255, 255, 255);
      pdf.rect(0, 0, 297, 40, 'F');
      
      try {
        // Since we can't easily fetch local assets in the node environment for PDF generation in browser 
        // without knowing if they are dataURLs or accessible, we'll use drawing or placeholders if needed, 
        // but typically /logo_empresa.png works if the user is in the browser.
        pdf.addImage('/logo_empresa.png', 'PNG', 10, 5, 45, 25);
        pdf.addImage('/lexium.png', 'PNG', 242, 5, 45, 25);
      } catch (e) {
        console.error("Logo load error", e);
      }

      pdf.setTextColor(148, 163, 184); // slate-400
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(8);
      pdf.text('PAINEL DE GESTÃO EDUCACIONAL', 148.5, 12, { align: 'center' });

      pdf.setTextColor(30, 41, 59); // slate-800
      pdf.setFontSize(22);
      pdf.text(schoolName.toUpperCase(), 148.5, 22, { align: 'center' });

      pdf.setTextColor(100, 116, 139); // slate-500
      pdf.setFontSize(10);
      pdf.text('SISTEMA DE ACOMPANHAMENTO DE APRENDIZAGEM', 148.5, 30, { align: 'center' });
      
      pdf.setDrawColor(226, 232, 240); // slate-200
      pdf.line(10, 38, 287, 38);
    };

    addHeader(doc);

    doc.setFontSize(14);
    doc.setFont('helvetica', 'bold');
    doc.text(`RELATÓRIO DE TURMA: ${cls.name}`, 10, 50);
    doc.setFontSize(10);
    doc.setFont('helvetica', 'normal');
    doc.text(`Ciclo Avaliativo: Simulado ${currentSimCycle}`, 10, 56);
    doc.text(`Data de Emissão: ${new Date().toLocaleDateString('pt-BR')}`, 287, 56, { align: 'right' });

    const tableData = cls.students.map(s => {
      const sim = s.simulations?.[simKey];
      return [
        s.name,
        s.indicators.BF ? "SIM" : "NÃO",
        s.indicators.NEE ? "SIM" : "NÃO",
        s.indicators.PPI ? "SIM" : "NÃO",
        s.indicators.BA ? "SIM" : "NÃO",
        `${sim?.commonWords ?? 0}%`,
        `${sim?.complexWords ?? 0}%`,
        `${sim?.childrenStory ?? 0}%`,
        sim?.classification || "NÃO AVALIADO"
      ];
    });

    autoTable(doc, {
      startY: 62,
      head: [["ESTUDANTE", "BF", "NEE", "PPI", "BA", "COMMON (%)", "COMPLEX (%)", "STORY (%)", "CLASSIFICAÇÃO"]],
      body: tableData,
      theme: 'grid',
      headStyles: { 
        fillColor: [90, 90, 64], // #5A5A40
        textColor: [255, 255, 255],
        fontSize: 8,
        fontStyle: 'bold',
        halign: 'center'
      },
      styles: { 
        fontSize: 8,
        cellPadding: 3
      },
      columnStyles: {
        0: { fontStyle: 'bold', minCellWidth: 60 },
        1: { halign: 'center' },
        2: { halign: 'center' },
        3: { halign: 'center' },
        4: { halign: 'center' },
        5: { halign: 'center' },
        6: { halign: 'center' },
        7: { halign: 'center' },
        8: { halign: 'center', fontStyle: 'bold' }
      }
    });

    doc.save(`Relatorio_${cls.name}_Simulado_${currentSimCycle}.pdf`);
  };

  const generateGeneralReport = () => {
    const doc = new jsPDF('l', 'mm', 'a4');
    
    // Institutional Header
    const addHeader = (pdf: jsPDF) => {
      pdf.setFillColor(255, 255, 255);
      pdf.rect(0, 0, 297, 40, 'F');
      
      try {
        pdf.addImage('/logo_empresa.png', 'PNG', 10, 5, 45, 25);
        pdf.addImage('/lexium.png', 'PNG', 242, 5, 45, 25);
      } catch (e) {}

      pdf.setTextColor(148, 163, 184);
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(8);
      pdf.text('PAINEL DE GESTÃO EDUCACIONAL', 148.5, 12, { align: 'center' });

      pdf.setTextColor(30, 41, 59);
      pdf.setFontSize(22);
      pdf.text(schoolName.toUpperCase(), 148.5, 22, { align: 'center' });

      pdf.setTextColor(100, 116, 139);
      pdf.setFontSize(10);
      pdf.text('SISTEMA DE ACOMPANHAMENTO DE APRENDIZAGEM', 148.5, 30, { align: 'center' });
      
      pdf.line(10, 38, 287, 38);
    };

    addHeader(doc);

    doc.setFontSize(14);
    doc.setFont('helvetica', 'bold');
    doc.text(`RELATÓRIO GERAL INTEGRADO`, 10, 50);
    doc.setFontSize(10);
    doc.setFont('helvetica', 'normal');
    doc.text(`Instituição: ${schoolName}`, 10, 56);
    doc.text(`Data de Emissão: ${new Date().toLocaleDateString('pt-BR')}`, 287, 56, { align: 'right' });

    const allRows: any[] = [];
    classes.forEach(cls => {
      cls.students.forEach(s => {
        [1, 2, 3, 4].forEach(cycle => {
          const simKey = `s${cycle}` as keyof NonNullable<Student['simulations']>;
          const sim = s.simulations?.[simKey];
          
          allRows.push([
            cls.name,
            s.name,
            s.indicators.BF ? "SIM" : "NÃO",
            s.indicators.NEE ? "SIM" : "NÃO",
            s.indicators.PPI ? "SIM" : "NÃO",
            s.indicators.BA ? "SIM" : "NÃO",
            `Sim. ${cycle}`,
            `${sim?.commonWords ?? 0}%`,
            `${sim?.complexWords ?? 0}%`,
            `${sim?.childrenStory ?? 0}%`,
            sim?.classification || "NÃO AVALIADO"
          ]);
        });
      });
    });

    autoTable(doc, {
      startY: 62,
      head: [["TURMA", "ESTUDANTE", "BF", "NEE", "PPI", "BA", "SIM.", "COMMON", "COMPLEX", "STORY", "CLASSIFICAÇÃO"]],
      body: allRows,
      theme: 'striped',
      headStyles: { 
        fillColor: [30, 41, 59],
        textColor: [255, 255, 255],
        fontSize: 7,
        fontStyle: 'bold',
        halign: 'center'
      },
      styles: { 
        fontSize: 7,
        cellPadding: 2
      },
      columnStyles: {
        0: { minCellWidth: 25 },
        1: { minCellWidth: 50, fontStyle: 'bold' },
        2: { halign: 'center' },
        3: { halign: 'center' },
        4: { halign: 'center' },
        5: { halign: 'center' },
        6: { halign: 'center' },
        10: { halign: 'center', fontStyle: 'bold' }
      },
      rowPageBreak: 'avoid'
    });

    doc.save(`Relatorio_Geral_${schoolName.split(' ').join('_')}.pdf`);
  };

  useEffect(() => {
    // Initial check for VAAR issues to show the effect once
    const problematicClass = classes.find(cls => {
      const ppi = cls.students.filter(s => s.indicators.PPI);
      const ba = cls.students.filter(s => s.indicators.BA);
      if (ppi.length === 0 || ba.length === 0) return false;
      const ppiAvg = ppi.reduce((acc, s) => acc + (s.score || 0), 0) / ppi.length;
      const baAvg = ba.reduce((acc, s) => acc + (s.score || 0), 0) / ba.length;
      return (baAvg - ppiAvg) > 20;
    });

    if (problematicClass && !showVAARAnnouncement) {
      const timer = setTimeout(() => triggerVAARAlert(problematicClass.name), 1500);
      return () => clearTimeout(timer);
    }
  }, []);

  const allAvailableTargets = [...NEUROSPOT_PREDEFINED, ...customTargets];

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'correta': return 'text-emerald-600 bg-emerald-50 border-emerald-100';
      case 'mal_pronunciada': return 'text-amber-600 bg-amber-50 border-amber-100';
      case 'substituida': return 'text-orange-600 bg-orange-50 border-orange-100';
      case 'omitida': return 'text-rose-600 bg-rose-50 border-rose-100';
      case 'inserida': return 'text-blue-600 bg-blue-50 border-blue-100';
      default: return 'text-slate-600 bg-slate-50 border-slate-100';
    }
  };

  const calculateFinalClassification = () => {
    const validResults = stageResults.filter((r): r is EvaluationResult => r !== null);
    
    // Initial Validation
    if (![1, 2, 3].includes(gradeLevel)) return "Não Classificado: Série inválida.";
    if (stageResults.length !== 3) return "Não Classificado: Dados de etapas incompletos.";
    if (stageResults.some(r => r === null)) return "Aguardando conclusão de todas as etapas...";
    
    const results = stageResults as EvaluationResult[];
    if (results.some(r => r.resumo_erros.total_palavras_referencia === 0)) {
      return "Não Classificado: Dados de referência ausentes em uma etapa.";
    }

    // Metrics per Stage
    const stageMetrics = results.map(res => {
      const correct = res.resumo_erros.total_palavras_lidas_corretas;
      const total = res.resumo_erros.total_palavras_referencia;
      const criticalErrors = res.resumo_erros.erros_por_tipo.omitida + res.resumo_erros.erros_por_tipo.substituida;
      const totalErrors = res.resumo_erros.total_erros;

      return {
        wcpm: correct, // duration is 60s
        accuracy: (correct / total) * 100,
        criticalErrors,
        totalErrors
      };
    });

    // Global Consolidation (Weighted)
    const weights = [0.2, 0.3, 0.5];
    const wcpmGlobal = stageMetrics.reduce((acc, m, i) => acc + (m.wcpm * weights[i]), 0);
    const accuracyGlobal = stageMetrics.reduce((acc, m, i) => acc + (m.accuracy * weights[i]), 0);
    
    const totalCriticalGlobal = stageMetrics.reduce((acc, m) => acc + m.criticalErrors, 0);
    const totalErrorsGlobal = stageMetrics.reduce((acc, m) => acc + m.totalErrors, 0);
    const ratioCriticalGlobal = totalErrorsGlobal > 0 ? (totalCriticalGlobal / totalErrorsGlobal) * 100 : 0;

    // Classification Logic (Benchmarks)
    if (gradeLevel === 1) {
      if (wcpmGlobal >= 40 && accuracyGlobal >= 95 && ratioCriticalGlobal <= 10) return "FLUENT";
      if (wcpmGlobal >= 25 && wcpmGlobal < 40 && accuracyGlobal >= 85 && ratioCriticalGlobal <= 25) return "TRANSITIONAL";
      if (wcpmGlobal >= 10 && wcpmGlobal < 25 && accuracyGlobal >= 70 && ratioCriticalGlobal <= 40) return "EMERGENT";
      return "PRE-READER";
    }

    if (gradeLevel === 2) {
      if (wcpmGlobal >= 60 && accuracyGlobal >= 95 && ratioCriticalGlobal <= 10) return "FLUENT";
      if (wcpmGlobal >= 40 && wcpmGlobal < 60 && accuracyGlobal >= 85 && ratioCriticalGlobal <= 25) return "TRANSITIONAL";
      if (wcpmGlobal >= 20 && wcpmGlobal < 40 && accuracyGlobal >= 70 && ratioCriticalGlobal <= 40) return "EMERGENT";
      return "PRE-READER";
    }

    if (gradeLevel === 3) {
      if (wcpmGlobal >= 80 && accuracyGlobal >= 95 && ratioCriticalGlobal <= 10) return "FLUENT";
      if (wcpmGlobal >= 50 && wcpmGlobal < 80 && accuracyGlobal >= 85 && ratioCriticalGlobal <= 25) return "TRANSITIONAL";
      if (wcpmGlobal >= 30 && wcpmGlobal < 50 && accuracyGlobal >= 70 && ratioCriticalGlobal <= 40) return "EMERGENT";
      return "PRE-READER";
    }

    return "Não Classificado";
  };

const getLevelColor = (level: string) => {
  if (!level || level === 'NÃO AVALIADO') return "bg-slate-100 text-slate-400 shadow-none";
  if (level === "PRE-READER") return "bg-rose-500 text-white shadow-rose-200";
  if (level === "EMERGENT") return "bg-orange-500 text-white shadow-orange-200";
  if (level === "TRANSITIONAL") return "bg-amber-500 text-white shadow-amber-200";
  if (level === "FLUENT") return "bg-emerald-500 text-white shadow-emerald-200";
  return "bg-slate-500 text-white";
};

const ClassificationBadge = ({ value }: { value?: string }) => {
  const isEvaluated = value && value !== 'NÃO AVALIADO';
  
  const getBadgeStyle = (val: string) => {
    if (val === 'FLUENT') return 'bg-emerald-50 text-emerald-600 border-emerald-200';
    if (val === 'TRANSITIONAL') return 'bg-amber-50 text-amber-600 border-amber-200';
    if (val === 'EMERGENT') return 'bg-orange-50 text-orange-600 border-orange-200';
    if (val === 'PRE-READER') return 'bg-rose-50 text-rose-600 border-rose-200';
    return 'bg-white text-slate-300 border-slate-100';
  };

  return (
    <div className={`px-4 py-2 rounded-xl text-[10px] font-black uppercase tracking-tight border min-w-[120px] shadow-sm transform transition-transform hover:scale-105 cursor-default ${getBadgeStyle(value || 'NÃO AVALIADO')}`}>
      {value || 'NÃO AVALIADO'}
    </div>
  );
};

  const handleLoginSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (loginUser.trim() === 'Lexium@Bilingue2026' && loginPass === 'Lex@123') {
      setIsAuthenticated(true);
      setShowLanguageSelector(true);
      setLoginError('');
    } else {
      setLoginError('Usuário ou senha incorretos.');
    }
  };

  const handleSelectLanguage = (lang: Language) => {
    setSelectedLanguage(lang);
    setShowLanguageSelector(false);
  };

  const tLocal = (str: string) => t(str, selectedLanguage);

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen bg-[#F5F5F0] flex items-center justify-center p-6 font-sans">
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="max-w-md w-full bg-white rounded-[40px] p-10 md:p-12 border border-slate-200/60 shadow-xl flex flex-col items-center gap-8 relative overflow-hidden"
        >
          <div className="absolute top-0 inset-x-0 h-2 bg-gradient-to-r from-[#5A5A40] via-teal-100 to-slate-900" />
          
          <div className="flex flex-col items-center gap-3">
            <img 
              alt="Lexium Logo" 
              src="/lexium.png" 
              className="h-20 w-auto object-contain transition-all hover:scale-105"
              referrerPolicy="no-referrer"
            />
            <p className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-400 mt-2">
              LIRA Voice AI Portal
            </p>
          </div>

          <form onSubmit={handleLoginSubmit} className="w-full space-y-6">
            <div className="space-y-2 text-left">
              <label className="text-[11px] font-black text-slate-500 uppercase tracking-widest block">
                Usuário / Login
              </label>
              <input
                id="login-username"
                type="text"
                required
                value={loginUser}
                onChange={(e) => setLoginUser(e.target.value)}
                placeholder="Ex: Lexium@Bilingue2026"
                className="w-full bg-slate-50 border border-slate-200 rounded-2xl px-5 py-4 font-bold text-slate-900 placeholder:text-slate-305 outline-none focus:ring-4 focus:ring-[#5A5A40]/10 focus:border-[#5A5A40] transition-all"
              />
            </div>

            <div className="space-y-2 text-left">
              <label className="text-[11px] font-black text-slate-500 uppercase tracking-widest block">
                Senha / Password
              </label>
              <input
                id="login-password"
                type="password"
                required
                value={loginPass}
                onChange={(e) => setLoginPass(e.target.value)}
                placeholder="••••••••"
                className="w-full bg-slate-50 border border-slate-200 rounded-2xl px-5 py-4 font-bold text-slate-900 placeholder:text-slate-305 outline-none focus:ring-4 focus:ring-[#5A5A40]/10 focus:border-[#5A5A40] transition-all"
              />
            </div>

            {loginError && (
              <motion.div 
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                className="flex items-center gap-2 text-rose-600 bg-rose-50 border border-rose-100 px-4 py-3 rounded-xl text-xs font-bold w-full text-left"
              >
                <AlertCircle size={16} className="shrink-0" />
                <span>{loginError}</span>
              </motion.div>
            )}

            <button
              id="login-submit-button"
              type="submit"
              className="w-full py-4 bg-[#5A5A40] text-white rounded-2xl font-black text-xs uppercase tracking-widest shadow-lg shadow-[#5A5A40]/20 hover:bg-[#4E4E37] hover:shadow-xl hover:shadow-[#5A5A40]/30 transition-all cursor-pointer"
            >
              Acessar Sistema
            </button>
          </form>

          <footer className="text-center">
            <span className="text-[9px] font-black text-slate-400 uppercase tracking-[0.25em]">
              Developed by HENRIQUE MORAIS © 2026
            </span>
          </footer>
        </motion.div>
      </div>
    );
  }

  if (showLanguageSelector) {
    return (
      <div className="min-h-screen bg-[#F5F5F0] flex items-center justify-center p-6 font-sans">
        <motion.div 
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          className="max-w-2xl w-full bg-white rounded-[40px] p-12 md:p-16 border border-slate-200/60 shadow-xl text-center space-y-10 relative overflow-hidden"
        >
          <div className="absolute top-0 inset-x-0 h-2 bg-gradient-to-r from-[#5A5A40] via-amber-400 to-[#5A5A40]" />
          
          <div className="space-y-2">
            <p className="text-[10px] font-black uppercase tracking-[0.3em] text-[#5A5A40]">
              MÓDULO DE IDIOMAS / IDIOMA DEL SISTEMA
            </p>
            <h2 className="text-3xl font-black text-slate-900 tracking-tight">
              Selecione o Idioma do Sistema
            </h2>
            <p className="text-xs font-bold text-slate-400 tracking-normal uppercase tracking-widest">
              Select key language / Seleccione idioma
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-8 pt-4">
            <motion.button
              id="btn-lang-en"
              whileHover={{ scale: 1.03 }}
              whileTap={{ scale: 0.98 }}
              onClick={() => handleSelectLanguage('en')}
              className="bg-slate-50 hover:bg-white border-2 border-slate-100 hover:border-[#5A5A40]/40 rounded-[32px] p-8 flex flex-col items-center justify-center gap-6 shadow-sm hover:shadow-lg transition-all focus:outline-none"
            >
              <div className="w-full aspect-[3/2] overflow-hidden rounded-2xl border border-slate-200 shadow-md">
                <img 
                  alt="English Flag" 
                  src="/usuk.png" 
                  className="w-full h-full object-cover transition-transform hover:scale-105"
                  referrerPolicy="no-referrer"
                />
              </div>
              <div className="space-y-1">
                <p className="font-black text-xl text-slate-900">Inglês</p>
                <p className="text-xs font-bold text-slate-400 uppercase tracking-widest">English Language</p>
              </div>
            </motion.button>

            <motion.button
              id="btn-lang-es"
              whileHover={{ scale: 1.03 }}
              whileTap={{ scale: 0.98 }}
              onClick={() => handleSelectLanguage('es')}
              className="bg-slate-50 hover:bg-white border-2 border-slate-100 hover:border-[#5A5A40]/40 rounded-[32px] p-8 flex flex-col items-center justify-center gap-6 shadow-sm hover:shadow-lg transition-all focus:outline-none"
            >
              <div className="w-full aspect-[3/2] overflow-hidden rounded-2xl border border-slate-200 shadow-md">
                <img 
                  alt="Spanish Flag" 
                  src="/esp.png" 
                  className="w-full h-full object-cover transition-transform hover:scale-105"
                  referrerPolicy="no-referrer"
                />
              </div>
              <div className="space-y-1">
                <p className="font-black text-xl text-slate-900">Espanhol</p>
                <p className="text-xs font-bold text-slate-400 uppercase tracking-widest">Idioma Español</p>
              </div>
            </motion.button>
          </div>

          <div className="pt-2">
            <span className="text-[9px] font-black text-slate-400 uppercase tracking-[0.25em]">
              Developed by HENRIQUE MORAIS © 2026 - Trails Bilingue
            </span>
          </div>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F5F5F0] text-[#1A1A1A] font-sans">
      {/* Universal Institutional Header */}
      <header className={`w-full bg-white border-b border-slate-200 shadow-sm print:hidden transition-all duration-500 ${appView === 'MANAGEMENT' ? 'h-32' : 'h-28'}`}>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-full flex items-center justify-between gap-8">
          <div className="flex items-center shrink-0">
            <img 
              alt="Trails School Logo" 
              referrerPolicy="no-referrer" 
              src="/trails.png" 
              className="h-16 md:h-20 w-auto object-contain transition-transform hover:scale-105"
            />
          </div>
          
          <div className="flex flex-col items-center text-center flex-1 min-w-0 py-2 px-6">
            <span className="text-[9px] md:text-[10px] font-black text-slate-400 uppercase tracking-[0.3em] mb-1">
              {appView === 'MANAGEMENT' ? 'Painel de Gestão Educacional' : 'LITERACY INTERVENTION & READING ASSESSMENT'}
            </span>
            <div className="flex items-center justify-center gap-3 group">
              {isEditingSchoolName ? (
                <input
                  autoFocus
                  className="text-xl md:text-2xl font-black text-slate-800 bg-slate-50 border-b-2 border-[#5A5A40] outline-none text-center px-4"
                  value={schoolName}
                  onChange={(e) => setSchoolName(e.target.value)}
                  onBlur={() => setIsEditingSchoolName(false)}
                  onKeyDown={(e) => e.key === 'Enter' && setIsEditingSchoolName(false)}
                />
              ) : (
                <h1 className="text-xl md:text-2xl lg:text-3xl font-black text-slate-800 tracking-normal leading-tight mb-0.5">
                  {schoolName}
                </h1>
              )}
              <button 
                onClick={() => setIsEditingSchoolName(!isEditingSchoolName)}
                className="p-1.5 text-slate-300 hover:text-[#5A5A40] transition-colors"
              >
                <Pencil size={18} />
              </button>
            </div>
            <p className="text-[10px] md:text-xs font-bold text-slate-500 uppercase tracking-[0.15em]">
              {appView === 'MANAGEMENT' ? 'Sistema de Acompanhamento de Aprendizagem' : 'LIRA Voice AI — Bilingual Reading Fluency'}
            </p>
          </div>

          <div className="flex items-center justify-end gap-3 shrink-0">
            {/* Language Switcher with Dual Flags */}
            <div className="flex items-center bg-slate-100 rounded-2xl p-1 border border-slate-200 shadow-sm shrink-0">
              {/* English Flag button */}
              <button
                id="header-lang-en"
                onClick={() => {
                  if (selectedLanguage !== 'en') {
                    setPendingLanguageChange('en');
                  }
                }}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl transition-all ${
                  selectedLanguage === 'en'
                    ? 'bg-white border border-slate-250 shadow-inner scale-[0.96] opacity-100 font-black'
                    : 'hover:bg-white/70 border border-transparent scale-100 opacity-55 hover:opacity-90'
                }`}
                title={selectedLanguage === 'en' ? "Change to English (Active)" : "Change to English"}
              >
                <img 
                  src="/usuk.png" 
                  alt="English Flag" 
                  className="w-5 h-3.5 object-cover rounded-[2px] shadow-sm shrink-0"
                  referrerPolicy="no-referrer"
                />
                <span className="text-[10px] uppercase tracking-wider text-slate-700 font-bold">
                  EN
                </span>
              </button>

              {/* Spanish Flag button */}
              <button
                id="header-lang-es"
                onClick={() => {
                  if (selectedLanguage !== 'es') {
                    setPendingLanguageChange('es');
                  }
                }}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl transition-all ${
                  selectedLanguage === 'es'
                    ? 'bg-white border border-slate-250 shadow-inner scale-[0.96] opacity-100 font-black'
                    : 'hover:bg-white/70 border border-transparent scale-100 opacity-55 hover:opacity-90'
                }`}
                title={selectedLanguage === 'es' ? "Cambiar a Español (Activo)" : "Cambiar a Español"}
              >
                <img 
                  src="/esp.png" 
                  alt="Spanish Flag" 
                  className="w-5 h-3.5 object-cover rounded-[2px] shadow-sm shrink-0"
                  referrerPolicy="no-referrer"
                />
                <span className="text-[10px] uppercase tracking-wider text-slate-700 font-bold">
                  ES
                </span>
              </button>
            </div>

            <img 
              alt="Logo Lexium" 
              referrerPolicy="no-referrer" 
              src="/lexium.png" 
              className="h-12 md:h-16 w-auto object-contain transition-transform hover:scale-105"
            />

            {/* Logout button */}
            <button
              id="header-logout"
              onClick={() => {
                setIsAuthenticated(false);
                setLoginUser('');
                setLoginPass('');
              }}
              className="p-2 text-slate-400 hover:text-rose-600 transition-colors rounded-xl hover:bg-rose-50"
              title={selectedLanguage === 'en' ? "Sair / Log Out" : "Salir / Log Out"}
            >
              <LogOut size={16} />
            </button>
          </div>
        </div>
      </header>

      {appView === 'MANAGEMENT' ? (
        /* SCHOOL MANAGEMENT VIEW */
        <main className="max-w-7xl mx-auto px-6 py-12 animate-in fade-in duration-700">
          {/* VAAR CENTERED FLASH ALERT */}
          <AnimatePresence>
            {showVAARAnnouncement && (
              <motion.div
                initial={{ opacity: 0, scale: 0.5, y: 100 }}
                animate={{ opacity: 1, scale: 1.1, y: 0 }}
                exit={{ opacity: 0, scale: 0.5, y: -100 }}
                className="fixed inset-0 z-[100] flex items-center justify-center p-6 bg-slate-900/40 backdrop-blur-sm pointer-events-none"
              >
                <div className="bg-white p-12 rounded-[56px] shadow-2xl border-8 border-rose-500 flex flex-col items-center gap-6 max-w-lg text-center">
                  <div className="w-24 h-24 bg-rose-500 rounded-full flex items-center justify-center shadow-lg shadow-rose-200">
                    <AlertCircle size={48} className="text-white animate-pulse" />
                  </div>
                  <div>
                    <h2 className="text-4xl font-black text-slate-900 mb-2">ATENÇÃO</h2>
                    <p className="text-xl font-bold text-rose-600 uppercase tracking-widest">Condicionalidade 3 - VAAR</p>
                    <p className="mt-4 text-slate-500 font-medium leading-relaxed">
                      Detectada disparidade significativa entre os resultados raciais na turma <span className="font-black text-[#5A5A40] underline">{showVAARAnnouncement.className}</span>.
                    </p>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          <header className="mb-12 flex flex-col xl:flex-row xl:items-center justify-between gap-8">
            <div className="flex flex-col md:flex-row md:items-center gap-8">
              <div className="flex items-center gap-3">
                <div className="p-3 bg-[#5A5A40] text-white rounded-2xl shadow-lg shadow-[#5A5A40]/20">
                  <GraduationCap size={32} />
                </div>
                <h1 className="text-4xl font-black text-slate-900 tracking-tight text-left">Gestão Escolar</h1>
              </div>
              
              <div className="flex items-center gap-4 bg-white/50 p-1 rounded-2xl border border-slate-100 shadow-inner">
                <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest pl-3">Simulado:</span>
                <div className="flex items-center gap-1">
                  {[1, 2, 3, 4].map((cycle) => (
                    <button
                      key={cycle}
                      onClick={() => setCurrentSimCycle(cycle as 1|2|3|4)}
                      className={`px-4 py-2 rounded-xl text-xs font-black transition-all ${currentSimCycle === cycle ? 'bg-blue-600 text-white shadow-md shadow-blue-200' : 'text-slate-400 hover:bg-slate-100'}`}
                    >
                      Sim. {cycle}
                    </button>
                  ))}
                </div>
              </div>

              <button 
                onClick={generateGeneralReport}
                className="px-6 py-3 bg-blue-50 text-blue-700 font-black text-[11px] uppercase tracking-widest rounded-2xl border border-blue-100 hover:bg-blue-600 hover:text-white transition-all shadow-sm"
              >
                Relatório Geral
              </button>
            </div>
            
            <div className="flex items-center gap-4">
              <div className="relative">
                <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
                <input 
                  id="input-busca-aluno"
                  placeholder="Buscar aluno..." 
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-12 pr-6 py-4 bg-white border border-slate-200 rounded-2xl text-sm focus:ring-4 focus:ring-[#5A5A40]/10 outline-none transition-all shadow-sm w-72"
                />
              </div>
              <button 
                id="btn-nova-turma"
                onClick={() => setIsAddingClass(true)}
                className="px-8 py-4 bg-slate-900 text-white font-black rounded-2xl flex items-center gap-2 hover:bg-black transition-all shadow-xl shadow-slate-200 uppercase tracking-widest text-xs"
              >
                <Plus size={18} strokeWidth={3} />
                Nova Turma
              </button>
            </div>
          </header>

          <div className="flex items-center gap-6 mb-12 border-b border-slate-100">
            <button 
              id="tab-turmas"
              onClick={() => setManagementTab('TURMAS')}
              className={`pb-4 border-b-4 font-black text-sm tracking-widest uppercase transition-all ${managementTab === 'TURMAS' ? 'border-[#5A5A40] text-[#5A5A40]' : 'border-transparent text-slate-400 hover:text-slate-600'}`}
            >
              Turmas
            </button>
            <button 
              id="tab-evolucao"
              onClick={() => {
                setManagementTab('EVOLUTION');
                setSelectedEvolutionClassId(null);
              }}
              className={`pb-4 border-b-4 font-black text-sm tracking-widest uppercase transition-all ${managementTab === 'EVOLUTION' ? 'border-[#5A5A40] text-[#5A5A40]' : 'border-transparent text-slate-400 hover:text-slate-600'}`}
            >
              Evolução
            </button>
          </div>

          {managementTab === 'TURMAS' ? (
            <>
              {/* Legend Area */}
              <div className="mb-8 flex flex-wrap items-center gap-8 p-8 bg-white rounded-[40px] border border-slate-100 shadow-sm animate-in slide-in-from-top-4 duration-500">
                <div className="flex items-center gap-4">
                  <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center text-xs font-black border border-blue-100 shadow-sm">BF</div>
                  <div className="flex flex-col text-left">
                    <span className="text-xs font-bold text-slate-900">Bolsa Família</span>
                    <span className="text-[10px] font-medium text-slate-400 uppercase tracking-tight leading-none mt-0.5">Indicador Socioeconômico</span>
                  </div>
                </div>
                <div className="w-px h-10 bg-slate-100 hidden md:block"></div>
                <div className="flex items-center gap-4">
                  <div className="w-10 h-10 rounded-xl bg-orange-50 text-orange-600 flex items-center justify-center text-xs font-black border border-orange-100 shadow-sm">NEE</div>
                  <div className="flex flex-col text-left">
                    <span className="text-xs font-bold text-slate-900">Neurodivergente</span>
                    <span className="text-[10px] font-medium text-slate-400 uppercase tracking-tight leading-none mt-0.5">Nec. Educacionais Especiais</span>
                  </div>
                </div>
                <div className="w-px h-10 bg-slate-100 hidden md:block"></div>
                <div className="flex items-center gap-4">
                  <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center text-xs font-black border border-emerald-100 shadow-sm">PPI</div>
                  <div className="flex flex-col text-left">
                    <span className="text-xs font-bold text-slate-900">Cor/Etnia</span>
                    <span className="text-[10px] font-medium text-slate-400 uppercase tracking-tight leading-none mt-0.5">Preto, Pardo, Indígena</span>
                  </div>
                </div>
                <div className="w-px h-10 bg-slate-100 hidden md:block"></div>
                <div className="flex items-center gap-4">
                  <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center text-xs font-black border border-indigo-100 shadow-sm">BA</div>
                  <div className="flex flex-col text-left">
                    <span className="text-xs font-bold text-slate-900">Cor/Etnia</span>
                    <span className="text-[10px] font-medium text-slate-400 uppercase tracking-tight leading-none mt-0.5">Branco, Amarelo</span>
                  </div>
                </div>
              </div>

              {/* Classes Grid */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-10">
                <AnimatePresence>
                  {isAddingClass && (
                    <motion.div 
                      initial={{ opacity: 0, scale: 0.9 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.9 }}
                      className="bg-white rounded-[48px] p-10 shadow-sm border-4 border-dashed border-[#5A5A40]/30 flex flex-col justify-center items-center gap-6 min-h-[400px]"
                    >
                      <div className="w-20 h-20 rounded-3xl bg-[#5A5A40]/10 text-[#5A5A40] flex items-center justify-center">
                        <Plus size={40} />
                      </div>
                      <div className="w-full space-y-4">
                        <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest text-center block">Nome da Nova Turma</label>
                        <input
                          autoFocus
                          placeholder="EX: 3° ANO C"
                          className="w-full bg-slate-50 px-6 py-4 rounded-2xl text-xl font-black text-center text-slate-900 outline-none border-2 border-transparent focus:border-[#5A5A40] transition-all uppercase"
                          value={newClassName}
                          onChange={(e) => setNewClassName(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') addNewClass();
                            if (e.key === 'Escape') setIsAddingClass(false);
                          }}
                        />
                      </div>
                      <div className="flex gap-4 w-full">
                        <button 
                          onClick={addNewClass}
                          className="flex-1 py-4 bg-[#5A5A40] text-white rounded-2xl font-black text-xs uppercase tracking-widest shadow-lg shadow-[#5A5A40]/20"
                        >
                          Confirmar
                        </button>
                        <button 
                          onClick={() => setIsAddingClass(false)}
                          className="flex-1 py-4 bg-slate-100 text-slate-500 rounded-2xl font-black text-xs uppercase tracking-widest"
                        >
                          Cancelar
                        </button>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>

                {classes.map((cls) => {
                  const bfCount = cls.students.filter(s => s.indicators.BF).length;
                  const isVulnerable = cls.students.length > 0 && (bfCount / cls.students.length) > 0.35;
                  
                  const ppiStudents = cls.students.filter(s => s.indicators.PPI);
                  const baStudents = cls.students.filter(s => s.indicators.BA);
                  const ppiAvg = ppiStudents.length > 0 ? ppiStudents.reduce((acc, s) => acc + (s.score || 0), 0) / ppiStudents.length : 0;
                  const baAvg = baStudents.length > 0 ? baStudents.reduce((acc, s) => acc + (s.score || 0), 0) / baStudents.length : 0;
                  const vaarIssue = (baAvg - ppiAvg) > 20;

                  return (
                  <motion.div 
                    key={cls.id}
                    initial={{ opacity: 0, scale: 0.95 }}
                    animate={{ opacity: 1, scale: 1 }}
                    className={`bg-white rounded-[48px] p-10 shadow-sm border flex flex-col h-full group/card transition-all ${isVulnerable ? 'border-amber-200' : 'border-slate-100'}`}
                  >
                    <div className="flex items-start gap-4 mb-8">
                      <div className={`p-4 rounded-3xl shrink-0 shadow-sm border ${isVulnerable ? 'bg-amber-50 text-amber-600 border-amber-100' : 'bg-slate-50 text-slate-600 border-slate-100'}`}>
                        <Users size={28} />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-4">
                          <div className="flex flex-col items-start gap-1 min-w-0">
                            <div className="flex items-center gap-3">
                              {editingClassId === cls.id ? (
                                <input
                                  autoFocus
                                  className="text-2xl font-black text-slate-900 bg-white border-b-2 border-[#5A5A40] outline-none uppercase"
                                  defaultValue={cls.name}
                                  onBlur={(e) => {
                                    const newName = e.target.value;
                                    if (newName) setClasses(prev => prev.map(c => c.id === cls.id ? { ...c, name: newName.toUpperCase() } : c));
                                    setEditingClassId(null);
                                  }}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                      const newName = (e.target as HTMLInputElement).value;
                                      if (newName) setClasses(prev => prev.map(c => c.id === cls.id ? { ...c, name: newName.toUpperCase() } : c));
                                      setEditingClassId(null);
                                    }
                                    if (e.key === 'Escape') setEditingClassId(null);
                                  }}
                                />
                              ) : (
                                <>
                                  <h2 className="text-2xl font-black text-slate-900 leading-tight tracking-tight uppercase">{cls.name}</h2>
                                  <button 
                                    className="shrink-0 p-2 text-slate-300 hover:text-[#5A5A40] transition-all"
                                    onClick={() => setEditingClassId(cls.id)}
                                  ><Pencil size={18} /></button>
                                </>
                              )}
                            </div>
                            {isVulnerable && (
                              <span className="flex items-center gap-1.5 px-2 py-0.5 bg-amber-100 text-amber-800 rounded-lg text-[9px] font-black uppercase tracking-widest border border-amber-200 shadow-sm">
                                <AlertCircle size={10} />
                                Turma Vulnerável
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-3">
                            <button 
                              onClick={() => generateClassReport(cls)}
                              className="shrink-0 flex items-center gap-2 px-4 py-2 bg-emerald-50 text-emerald-700 hover:bg-emerald-600 hover:text-white rounded-xl transition-all font-black text-[10px] uppercase tracking-widest border border-emerald-100/50"
                            >
                              <ChartColumn size={14} />
                              Relatório
                            </button>
                            {(cls.vaarAlert || vaarIssue) && (
                              <div className="group relative shrink-0">
                                <button 
                                  onClick={() => triggerVAARAlert(cls.name)}
                                  className="flex items-center gap-2 px-4 py-2 bg-rose-50 text-rose-600 rounded-xl border border-rose-100/50 shadow-sm cursor-help hover:bg-rose-100 transition-colors"
                                >
                                  <div className="w-2.5 h-2.5 rounded-full bg-rose-500 animate-pulse"></div>
                                  <span className="font-black text-[10px] uppercase tracking-widest">VAAR</span>
                                </button>
                                <div className="absolute bottom-full right-0 mb-3 w-80 p-6 bg-slate-900 text-white text-[11px] rounded-[32px] opacity-0 group-hover:opacity-100 transition-all duration-300 pointer-events-none z-50 shadow-2xl border border-white/10 translate-y-2 group-hover:translate-y-0">
                                  <div className="flex items-center gap-2 mb-4">
                                    <div className="w-3 h-3 rounded-full bg-rose-500 animate-pulse"></div>
                                    <p className="font-black text-rose-300 uppercase tracking-widest">Condicionalidade 3 - VAAR</p>
                                  </div>
                                  <p className="font-medium leading-relaxed opacity-80 mb-4 italic">Concentração desproporcional de estudantes PPI em níveis pré-leitores detectada nesta turma.</p>
                                  <div className="grid grid-cols-2 gap-4 pt-4 border-t border-white/10">
                                    <div className="space-y-1">
                                      <p className="text-slate-500 text-left uppercase font-black text-[9px]">Grupo PPI</p>
                                      <p className="text-base text-left font-black">{Math.floor(ppiAvg)}% Fluência</p>
                                      <p className="text-[10px] text-left text-rose-400 font-bold">{ppiStudents.length} Estudantes</p>
                                    </div>
                                    <div className="space-y-1">
                                      <p className="text-slate-500 text-left uppercase font-black text-[9px]">Grupo BA</p>
                                      <p className="text-base text-left font-black">{Math.floor(baAvg)}% Fluência</p>
                                      <p className="text-[10px] text-left text-slate-400 font-bold">{baStudents.length} Estudantes</p>
                                    </div>
                                  </div>
                                </div>
                              </div>
                            )}
                            <button 
                              className="shrink-0 p-2.5 bg-rose-50 text-rose-600 hover:bg-rose-600 hover:text-white rounded-xl transition-all border border-rose-100/50" 
                              title="Excluir Turma"
                              onClick={() => setDeletingId({ type: 'CLASS', id: cls.id })}
                            >
                              <Trash2 size={16} />
                            </button>
                          </div>
                        </div>
                        <div className="mt-2 text-xs font-bold text-slate-400 uppercase tracking-widest text-left">{cls.students.length} Estudantes</div>
                      </div>
                    </div>

                    <div className="space-y-3 flex-1 overflow-y-auto max-h-[400px] mb-8 pr-2 custom-scrollbar">
                      {cls.students.filter(s => s.name.toLowerCase().includes(searchTerm.toLowerCase())).map((student) => (
                        <motion.div 
                          key={student.id}
                          layout
                          className="relative group/student flex flex-col gap-3 p-5 bg-slate-50 rounded-[24px] transition-all border border-transparent hover:border-[#5A5A40]/20 hover:bg-white shadow-xs"
                        >
                          <div className="flex items-center justify-between">
                            {editingStudentId === student.id ? (
                              <div className="flex-1 flex items-center gap-3">
                                <input
                                  autoFocus
                                  className="flex-1 bg-white px-3 py-2 border-2 border-[#5A5A40] rounded-xl text-sm font-black text-slate-800 outline-none"
                                  defaultValue={student.name}
                                  onBlur={(e) => updateStudentName(cls.id, student.id, e.target.value)}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') updateStudentName(cls.id, student.id, (e.target as HTMLInputElement).value);
                                    if (e.key === 'Escape') setEditingStudentId(null);
                                  }}
                                />
                                <button onClick={() => setEditingStudentId(null)} className="p-2 bg-slate-200 text-slate-600 rounded-xl hover:bg-slate-300">
                                  <X size={14} />
                                </button>
                              </div>
                            ) : (
                              <button 
                                onClick={() => {
                                  setSelectedStudent(student);
                                  setAppView('EVALUATION');
                                }}
                                className="flex-1 text-left font-black text-slate-700 hover:text-[#5A5A40] transition-colors flex items-center gap-4 group/btn"
                              >
                                <div className="w-10 h-10 rounded-full flex items-center justify-center text-xs font-black shadow-sm transition-colors uppercase bg-white text-slate-400 border border-slate-100 group-hover/student:bg-[#5A5A40] group-hover/student:text-white group-hover/student:border-transparent">
                                  {student.name.charAt(0)}
                                </div>
                                <span className="text-sm tracking-tight">{student.name}</span>
                                <ChevronRight size={16} className="opacity-0 -translate-x-2 group-hover/student:opacity-100 group-hover/student:translate-x-0 transition-all text-[#5A5A40]" />
                              </button>
                            )}
                            <div className="flex items-center gap-3">
                              <div className="hidden sm:block">
                                <ClassificationBadge value={student.simulations?.[`s${currentSimCycle}` as keyof NonNullable<Student['simulations']>]?.classification} />
                              </div>
                              <div className="flex items-center gap-2">
                                <button 
                                   onClick={() => setEditingStudentId(student.id)}
                                 className="p-2 text-slate-300 hover:text-slate-600 hover:bg-slate-100 rounded-xl opacity-0 group-hover/student:opacity-100 transition-all"
                              ><Pencil size={14} /></button>
                              <button 
                                 onClick={() => setDeletingId({ type: 'STUDENT', id: student.id, parentId: cls.id })}
                                 className="p-2 text-slate-300 hover:text-rose-600 hover:bg-rose-50 rounded-xl opacity-0 group-hover/student:opacity-100 transition-all"
                              ><Trash2 size={14} /></button>
                            </div>
                          </div>
                        </div>
                          <div className="flex items-center gap-2 pl-14">
                            <button onClick={() => toggleIndicator(cls.id, student.id, 'BF')} className={`px-2 py-1 rounded-lg text-[9px] font-black tracking-widest border transition-all ${student.indicators.BF ? 'bg-blue-600 border-blue-600 text-white shadow-sm' : 'bg-white border-slate-200 text-slate-300'}`}>BF</button>
                            <button onClick={() => toggleIndicator(cls.id, student.id, 'NEE')} className={`px-2 py-1 rounded-lg text-[9px] font-black tracking-widest border transition-all ${student.indicators.NEE ? 'bg-orange-600 border-orange-600 text-white shadow-sm' : 'bg-white border-slate-200 text-slate-300'}`}>NEE</button>
                            <div className="w-px h-3 bg-slate-200 mx-1"></div>
                            <button onClick={() => toggleIndicator(cls.id, student.id, 'PPI')} className={`px-2 py-1 rounded-lg text-[9px] font-black tracking-widest border transition-all ${student.indicators.PPI ? 'bg-emerald-600 border-emerald-600 text-white shadow-sm' : 'bg-white border-slate-200 text-slate-300'}`}>PPI</button>
                            <button onClick={() => toggleIndicator(cls.id, student.id, 'BA')} className={`px-2 py-1 rounded-lg text-[9px] font-black tracking-widest border transition-all ${student.indicators.BA ? 'bg-indigo-600 border-indigo-600 text-white shadow-sm' : 'bg-white border-slate-200 text-slate-300'}`}>BA</button>
                          </div>
                        </motion.div>
                      ))}
                      
                      {addingToClassId === cls.id && (
                        <motion.div initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} className="p-4 bg-white border-2 border-dashed border-[#5A5A40] rounded-[24px] flex flex-col gap-3">
                           <input
                             autoFocus
                             placeholder="NOME COMPLETO DO ESTUDANTE"
                             className="w-full bg-slate-50 px-4 py-2 rounded-xl text-sm font-black outline-none border border-slate-100"
                             value={newStudentName}
                             onChange={(e) => setNewStudentName(e.target.value)}
                             onKeyDown={(e) => {
                               if (e.key === 'Enter') confirmAddStudent(cls.id);
                               if (e.key === 'Escape') setAddingToClassId(null);
                             }}
                           />
                           <div className="flex gap-2">
                             <button onClick={() => confirmAddStudent(cls.id)} className="flex-1 py-2 bg-[#5A5A40] text-white rounded-xl text-[10px] font-black uppercase tracking-widest">Confirmar</button>
                             <button onClick={() => setAddingToClassId(null)} className="px-4 py-2 bg-slate-100 text-slate-500 rounded-xl text-[10px] font-black uppercase">Cancelar</button>
                           </div>
                        </motion.div>
                      )}
                    </div>

                    <div className="flex flex-col gap-4 mt-auto">
                      <button 
                        onClick={() => {
                          setManagementTab('EVOLUTION');
                          setSelectedEvolutionClassId(cls.id);
                        }}
                        className="w-full py-4 bg-[#5A5A40]/10 text-[#5A5A40] hover:bg-[#5A5A40] hover:text-white rounded-[24px] font-black text-xs uppercase tracking-widest transition-all flex items-center justify-center gap-3"
                      >
                        <TrendingUp size={18} />
                        Visualizar Evolução da Turma
                      </button>
                      <button 
                        onClick={() => startAddStudent(cls.id)}
                        className="w-full py-4 border-4 border-dashed border-slate-50 hover:border-slate-100 text-slate-300 hover:text-slate-500 rounded-[24px] font-black text-xs uppercase tracking-widest transition-all"
                      >
                        + Adicionar Estudante
                      </button>
                    </div>
                  </motion.div>
                )})}
              </div>
            </>
          ) : (
            /* EVOLUTION TAB CONTENT */
            <div className="animate-in fade-in slide-in-from-bottom-4 duration-700">
              {!selectedEvolutionClassId ? (
                /* IMG 1 STYLE: CLASSES LIST FOR EVOLUTION */
                <div className="space-y-8">
                  <div className="flex items-center gap-6">
                    <button 
                      onClick={() => setManagementTab('TURMAS')}
                      className="p-4 bg-white rounded-2xl border border-slate-100 shadow-sm text-slate-400 hover:text-slate-600 transition-colors"
                    >
                      <ChevronRight size={24} className="rotate-180" />
                    </button>
                    <div>
                      <div className="flex items-center gap-3">
                         <div className="w-12 h-12 bg-blue-600 text-white rounded-2xl flex items-center justify-center shadow-lg shadow-blue-200">
                            <TrendingUp size={24} />
                         </div>
                         <h2 className="text-3xl font-black text-slate-900 tracking-tight">Evolução dos Estudantes</h2>
                      </div>
                      <p className="text-slate-400 font-bold mt-1">Monitore o progresso e registre as classificações externas.</p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {classes.map(cls => (
                      <motion.button
                        key={cls.id}
                        whileHover={{ scale: 1.02, y: -4 }}
                        whileTap={{ scale: 0.98 }}
                        onClick={() => setSelectedEvolutionClassId(cls.id)}
                        className="bg-white p-8 rounded-[36px] border border-slate-100 shadow-sm flex items-center justify-between group hover:border-blue-200 transition-all text-left"
                      >
                        <div>
                          <h3 className="text-xl font-black text-slate-900 uppercase tracking-tight">{cls.name}</h3>
                          <span className="text-xs font-black text-slate-300 uppercase tracking-widest">{cls.students.length} ESTUDANTES</span>
                        </div>
                        <div className="p-3 bg-blue-50 text-blue-600 rounded-2xl group-hover:bg-blue-600 group-hover:text-white transition-all">
                          <ChevronRight size={20} />
                        </div>
                      </motion.button>
                    ))}
                  </div>
                </div>
              ) : (
                /* IMG 2 STYLE: DETAILED STUDENT EVOLUTION TABLE */
                <div className="space-y-6">
                  {/* Sub-header */}
                  <div className="flex items-center justify-between gap-6">
                    <div className="flex items-center gap-6">
                      <button 
                        onClick={() => setSelectedEvolutionClassId(null)}
                        className="p-3 bg-white rounded-xl border border-slate-100 shadow-sm text-slate-400 hover:text-slate-600 transition-colors"
                      >
                        <ChevronRight size={20} className="rotate-180" />
                      </button>
                      <h3 className="text-3xl font-black text-slate-900 uppercase tracking-tight">
                        {classes.find(c => c.id === selectedEvolutionClassId)?.name}
                      </h3>
                    </div>
                    <div className="bg-blue-50 text-blue-700 font-black text-[10px] uppercase tracking-widest px-6 py-3 rounded-xl border border-blue-100 shadow-sm">
                      Tabela de Acompanhamento
                    </div>
                  </div>

                  {/* Table Container */}
                  <div className="bg-white rounded-[48px] border border-slate-100 shadow-xl overflow-hidden">
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="bg-slate-50/50">
                            <th className="px-8 py-6 text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] border-b border-slate-100">Estudante</th>
                            <th className="px-6 py-6 text-[10px] font-black text-blue-600 uppercase tracking-[0.2em] border-b border-slate-100 text-center">Simulado 1</th>
                            <th className="px-6 py-6 text-[10px] font-black text-indigo-600 uppercase tracking-[0.2em] border-b border-slate-100 text-center">Simulado 2</th>
                            <th className="px-6 py-6 text-[10px] font-black text-emerald-600 uppercase tracking-[0.2em] border-b border-slate-100 text-center">Simulado 3</th>
                            <th className="px-6 py-6 text-[10px] font-black text-[#5A5A40] uppercase tracking-[0.2em] border-b border-slate-100 text-center">Simulado 4</th>
                            <th className="px-8 py-6 text-[10px] font-black text-slate-800 uppercase tracking-[0.2em] border-b border-slate-100 text-center">Classificação Final</th>
                          </tr>
                        </thead>
                        <tbody>
                          {classes.find(c => c.id === selectedEvolutionClassId)?.students.map((student) => {
                            const sims = student.simulations || {};
                            const finalClass = sims.s4?.classification && sims.s4?.classification !== 'NÃO AVALIADO' ? sims.s4?.classification : (sims.s3?.classification && sims.s3?.classification !== 'NÃO AVALIADO' ? sims.s3?.classification : (sims.s2?.classification && sims.s2?.classification !== 'NÃO AVALIADO' ? sims.s2?.classification : (sims.s1?.classification || 'NÃO AVALIADO')));
                            
                            return (
                              <tr key={student.id} className="hover:bg-slate-50/80 transition-colors">
                                <td className="px-8 py-4 border-b border-slate-50 last:border-b-0">
                                  <div className="flex items-center gap-4">
                                    <div className="w-10 h-10 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center text-xs font-black border border-blue-100">
                                      {student.name.charAt(0)}
                                    </div>
                                    <div className="flex items-center gap-3">
                                      <span className="text-sm font-black text-slate-800">{student.name}</span>
                                      {student.indicators.PPI && <span className="px-2 py-0.5 bg-emerald-50 text-emerald-600 rounded-md text-[8px] font-black uppercase tracking-tighter border border-emerald-100">PPI</span>}
                                      {student.indicators.BA && <span className="px-2 py-0.5 bg-indigo-50 text-indigo-600 rounded-md text-[8px] font-black uppercase tracking-tighter border border-indigo-100">BA</span>}
                                    </div>
                                  </div>
                                </td>
                                <td className="px-6 py-4 border-b border-slate-50 last:border-b-0 text-center">
                                  <ClassificationBadge value={sims.s1?.classification} />
                                </td>
                                <td className="px-6 py-4 border-b border-slate-50 last:border-b-0 text-center">
                                  <ClassificationBadge value={sims.s2?.classification} />
                                </td>
                                <td className="px-6 py-4 border-b border-slate-50 last:border-b-0 text-center">
                                  <ClassificationBadge value={sims.s3?.classification} />
                                </td>
                                <td className="px-6 py-4 border-b border-slate-50 last:border-b-0 text-center">
                                  <ClassificationBadge value={sims.s4?.classification} />
                                </td>
                                <td className="px-8 py-4 border-b border-slate-50 last:border-b-0 text-center">
                                  <div className={`inline-flex px-4 py-1.5 rounded-full text-[10px] font-black uppercase tracking-widest shadow-sm ${getLevelColor(finalClass)}`}>
                                    {finalClass}
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* CONFIRMATION MODAL */}
          <AnimatePresence>
            {deletingId && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="fixed inset-0 z-[200] flex items-center justify-center p-6 bg-slate-900/60 backdrop-blur-md"
              >
                <motion.div
                  initial={{ scale: 0.9, y: 20 }}
                  animate={{ scale: 1, y: 0 }}
                  className="bg-white rounded-[40px] p-10 max-w-sm w-full shadow-2xl border border-black/5"
                >
                  <div className="w-20 h-20 bg-rose-50 rounded-full flex items-center justify-center mx-auto mb-6">
                    <Trash2 size={32} className="text-rose-500" />
                  </div>
                  <h3 className="text-2xl font-black text-slate-900 text-center mb-2">Confirmar Exclusão</h3>
                  <p className="text-slate-500 text-center font-medium mb-8 leading-relaxed">
                    Você tem certeza que deseja excluir este {deletingId.type === 'CLASS' ? 'turma' : 'estudante'}? Esta ação não pode ser desfeita.
                  </p>
                  <div className="flex flex-col gap-3">
                    <button 
                      onClick={() => {
                        if (deletingId.type === 'CLASS') deleteClass(deletingId.id);
                        if (deletingId.type === 'STUDENT' && deletingId.parentId) deleteStudent(deletingId.parentId, deletingId.id);
                      }}
                      className="w-full py-4 bg-rose-600 text-white rounded-2xl font-black uppercase tracking-widest text-xs hover:bg-rose-700 transition-colors shadow-lg shadow-rose-200"
                    >
                      Excluir Definitivamente
                    </button>
                    <button 
                      onClick={() => setDeletingId(null)}
                      className="w-full py-4 bg-slate-100 text-slate-600 rounded-2xl font-black uppercase tracking-widest text-xs hover:bg-slate-200 transition-colors"
                    >
                      Manter Registro
                    </button>
                  </div>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>
        </main>
      ) : (
        /* ORIGINAL AI EVALUATION VIEW */
        <main className="max-w-5xl mx-auto px-4 pb-20 mt-8 animate-in slide-in-from-right duration-700">
          {/* Back to Management Button */}
          <div className="flex justify-between items-center mb-8">
            <button 
              onClick={() => setAppView('MANAGEMENT')}
              className="px-4 py-2 text-slate-500 hover:text-slate-800 flex items-center gap-2 font-bold uppercase tracking-widest text-[10px] transition-colors"
            >
              <ChevronRight size={18} className="rotate-180" />
              Voltar ao Painel
            </button>
            
            <div className="bg-[#5A5A40]/10 px-6 py-2 rounded-2xl border border-[#5A5A40]/10">
              <p className="text-[10px] font-black text-[#5A5A40] uppercase tracking-widest">Avaliando: {selectedStudent?.name || 'Novo Aluno'}</p>
            </div>
          </div>

          <div className="flex justify-center mb-8">
          <div className="inline-flex p-1 bg-white/50 backdrop-blur-sm rounded-2xl border border-black/5 shadow-sm">
            <button
              onClick={() => setAppModule('LIRA')}
              className={`px-6 py-2 rounded-xl text-xs font-black uppercase tracking-[0.2em] transition-all ${
                appModule === 'LIRA' 
                  ? 'bg-slate-800 text-white shadow-md' 
                  : 'text-slate-400 hover:text-slate-600'
              }`}
            >
              LIRA Voice AI
            </button>
            <button
              onClick={() => setAppModule('NEUROSPOT')}
              className={`px-6 py-2 rounded-xl text-xs font-black uppercase tracking-[0.2em] transition-all ${
                appModule === 'NEUROSPOT' 
                  ? 'bg-[#5A5A40] text-white shadow-md' 
                  : 'text-slate-400 hover:text-slate-600'
              }`}
            >
              Módulo NeuroSpot
            </button>
          </div>
        </div>

        {/* Stage Navigation Header (LIRA ONLY) */}
        {appModule === 'LIRA' && (
          <div className="flex flex-col lg:flex-row lg:items-center justify-between mb-8 gap-4">
            <div className="flex items-center gap-3 bg-white px-4 h-20 rounded-2xl border border-black/5 shadow-sm shrink-0">
            <span className="text-[9px] font-black uppercase tracking-widest text-[#5A5A40] whitespace-nowrap">Série / Ano</span>
            <div className="flex gap-1.5 shrink-0 items-center">
              {[1, 2, 3].map((lvl) => (
                <button
                  key={lvl}
                  onClick={() => setGradeLevel(lvl)}
                  className={`w-9 h-9 rounded-xl font-bold transition-all text-sm ${
                    gradeLevel === lvl 
                      ? 'bg-[#5A5A40] text-white shadow-lg scale-105' 
                      : 'bg-[#F9F9F7] text-slate-400 hover:bg-slate-100'
                  }`}
                >
                  {lvl}º
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-stretch gap-3 overflow-x-auto no-scrollbar flex-1 lg:justify-end">
            {stages.map((stage, idx) => {
            const isCompleted = stageResults[idx] !== null;
            const isActive = currentStageIndex === idx && !showFinalResult;
            return (
              <button
                key={stage.id}
                onClick={() => {
                  setCurrentStageIndex(idx);
                  setShowFinalResult(false);
                }}
                className={`flex-1 min-w-[130px] h-20 px-4 rounded-2xl border transition-all text-left flex flex-col justify-center ${
                  isActive 
                    ? 'border-[#5A5A40] bg-[#5A5A40] text-white shadow-lg' 
                    : isCompleted 
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-800' 
                      : 'border-black/5 bg-white text-slate-400'
                }`}
              >
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[10px] font-black uppercase tracking-widest opacity-60">Etapa {idx + 1}</span>
                  {isCompleted && <CheckCircle2 size={14} />}
                </div>
                <p className="text-sm font-bold truncate">{stage.name}</p>
              </button>
            );
          })}
          <button
            onClick={() => stageResults.every(r => r !== null) && setShowFinalResult(true)}
            disabled={!stageResults.every(r => r !== null)}
            className={`flex-1 min-w-[130px] h-20 px-4 rounded-2xl border transition-all text-left flex flex-col justify-center ${
              showFinalResult 
                ? 'border-emerald-600 bg-emerald-600 text-white shadow-lg' 
                : 'border-black/5 bg-white text-slate-400 disabled:opacity-50'
            }`}
          >
            <div className="flex items-center justify-between mb-1">
              <span className="text-[10px] font-black uppercase tracking-widest opacity-60">Final</span>
            </div>
            <p className="text-sm font-bold">Classificação</p>
          </button>
        </div>
      </div>
      )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          {/* Sidebar (NEUROSPOT ONLY) */}
          {appModule === 'NEUROSPOT' && (
            <div className="lg:col-span-4 space-y-6">
              <motion.section
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                className="bg-white rounded-[32px] p-6 shadow-sm border border-black/5"
              >
                <div className="mb-6">
                  <h3 className="text-lg font-serif font-bold mb-1">Banco de Imagens</h3>
                  <p className="text-xs text-slate-500 font-medium">Adicione figuras customizadas para o teste.</p>
                </div>

                <div className="space-y-4 mb-6 p-4 bg-slate-50 rounded-2xl border border-dashed border-slate-200">
                  <div className="flex flex-col gap-3">
                    <input
                      type="text"
                      placeholder="Significado (ex: Carro)"
                      value={newTargetWord}
                      onChange={(e) => setNewTargetWord(e.target.value)}
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#5A5A40]/20"
                    />
                    <div 
                      onClick={() => fileInputRef.current?.click()}
                      className="relative h-24 border-2 border-dashed border-slate-200 rounded-xl flex flex-col items-center justify-center cursor-pointer hover:bg-white transition-colors overflow-hidden"
                    >
                      {newTargetImage ? (
                        <img src={newTargetImage} alt="Preview" className="w-full h-full object-cover" />
                      ) : (
                        <>
                          <Plus size={20} className="text-slate-400 mb-1" />
                          <span className="text-[10px] font-bold text-slate-400 uppercase">Upload Imagem</span>
                        </>
                      )}
                      <input
                        type="file"
                        ref={fileInputRef}
                        onChange={handleImageUpload}
                        accept="image/*"
                        className="hidden"
                      />
                    </div>
                    <button
                      onClick={addCustomTarget}
                      disabled={!newTargetWord || !newTargetImage}
                      className="w-full py-2 bg-[#5A5A40] text-white rounded-xl text-xs font-black uppercase tracking-widest disabled:opacity-50 hover:scale-[1.02] transition-transform"
                    >
                      Adicionar Figura
                    </button>
                  </div>
                </div>

                <div className="space-y-3 max-h-[400px] overflow-y-auto pr-2 custom-scrollbar">
                  <p className="text-[10px] font-black uppercase tracking-widest text-slate-400 mb-2">Selecione para o Teste</p>
                  <div className="grid grid-cols-2 gap-2">
                    {allAvailableTargets.map((target) => {
                      const isSelected = neuroSpotTargets.includes(target.id);
                      return (
                        <div key={target.id} className="relative group">
                          <button
                            onClick={() => {
                              setNeuroSpotTargets(prev => 
                                isSelected ? prev.filter(id => id !== target.id) : [...prev, target.id]
                              );
                            }}
                            className={`w-full p-2 rounded-xl border transition-all flex flex-col items-center gap-1.5 ${
                              isSelected 
                                ? 'border-[#5A5A40] bg-[#5A5A40]/5 shadow-sm' 
                                : 'border-slate-100 bg-white hover:border-slate-200 text-slate-400'
                            }`}
                          >
                            <div className="w-10 h-10 flex items-center justify-center bg-slate-50 rounded-lg overflow-hidden shrink-0">
                              {target.emoji ? (
                                <span className="text-2xl">{target.emoji}</span>
                              ) : (
                                <img src={target.imageUrl} alt={target.word} className="w-full h-full object-cover" />
                              )}
                            </div>
                            <span className="text-[8px] font-black uppercase tracking-tight truncate w-full text-center">
                              {getTargetWord(target, selectedLanguage)}
                            </span>
                          </button>
                          {target.isCustom && (
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                removeCustomTarget(target.id);
                              }}
                              className="absolute -top-1 -right-1 w-4 h-4 bg-rose-500 text-white rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity z-10"
                            >
                              <X size={10} />
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </motion.section>
            </div>
          )}
          
          {/* Main Content Area */}
          <div className={`${appModule === 'NEUROSPOT' ? 'lg:col-span-8' : 'lg:col-span-12'} space-y-8`}>
            {appModule === 'LIRA' ? (
              !showFinalResult ? (
                <>
                  <motion.section 
                    key={currentStage.id + 'input'}
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="bg-white rounded-[32px] p-8 shadow-sm border border-black/5"
                  >
                  <div className="mb-4">
                    <h3 className="text-xl font-serif font-bold mb-1">{currentStage.name}</h3>
                    <p className="text-sm text-slate-500">{currentStage.description}</p>
                  </div>
                  <div className="flex items-center justify-between mb-4 mt-6">
                    <label className="text-xs font-bold uppercase tracking-widest text-[#5A5A40]">Reference Text</label>
                    <button 
                      onClick={() => setReferenceText('')}
                      className="p-2 hover:bg-rose-50 text-rose-600 rounded-lg transition-colors"
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                  <textarea
                    value={referenceText}
                    onChange={(e) => setReferenceText(e.target.value)}
                    className="w-full h-32 p-4 bg-[#F9F9F7] border border-[#1A1A1A]/10 rounded-2xl focus:outline-none focus:ring-2 focus:ring-[#5A5A40]/20 transition-all font-serif text-lg leading-relaxed resize-none"
                  />
                </motion.section>

                <motion.section 
                  key={currentStage.id + 'recorder'}
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.1 }}
                  className="bg-white rounded-[32px] p-8 shadow-sm border border-black/5 flex flex-col items-center justify-center min-h-[300px] relative overflow-hidden"
                >
                  <div className="mb-8 text-center">
                    {isRecording ? (
                      <div className="flex flex-col items-center gap-2">
                        <div className="w-4 h-4 bg-rose-500 rounded-full animate-ping mb-2" />
                        <span className="text-4xl font-mono font-medium tracking-tighter">{formatTime(timer)}</span>
                        <p className="text-sm font-medium text-slate-500">Gravando áudio do aluno...</p>
                      </div>
                    ) : audioUrl ? (
                      <div className="flex flex-col items-center gap-4">
                        <div className="bg-[#F9F9F7] p-6 rounded-2xl border border-black/5 w-full max-w-sm">
                          <audio src={audioUrl} controls className="w-full h-10" />
                        </div>
                        <p className="text-sm font-medium text-slate-500">Áudio pronto para análise</p>
                      </div>
                    ) : stageResults[currentStageIndex] ? (
                      <div className="flex flex-col items-center gap-4">
                        <div className="w-16 h-16 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center">
                          <CheckCircle2 size={32} />
                        </div>
                        <p className="text-sm font-medium text-slate-500">Etapa concluída. Analisado com sucesso.</p>
                        <button 
                          onClick={() => {
                            const newResults = [...stageResults];
                            newResults[currentStageIndex] = null;
                            setStageResults(newResults);
                          }}
                          className="text-xs font-bold text-rose-500 uppercase tracking-widest hover:underline"
                        >
                          Refazer esta etapa
                        </button>
                      </div>
                    ) : (
                      <div className="flex flex-col items-center gap-4">
                        <div className="w-20 h-20 bg-[#F9F9F7] rounded-full flex items-center justify-center text-[#5A5A40]/30">
                          <Volume2 size={40} />
                        </div>
                        <p className="text-sm font-bold uppercase tracking-widest text-slate-400">Pressione para iniciar a leitura</p>
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-4">
                    {!isRecording && !audioUrl && !stageResults[currentStageIndex] ? (
                      <button
                        onClick={startRecording}
                        className="w-20 h-20 bg-[#5A5A40] text-white rounded-full flex items-center justify-center hover:scale-105 transition-transform shadow-xl shadow-[#5A5A40]/20 group"
                      >
                        <Mic size={32} className="group-hover:scale-110 transition-transform" />
                      </button>
                    ) : isRecording ? (
                      <button
                        onClick={stopRecording}
                        className="w-20 h-20 bg-rose-500 text-white rounded-full flex items-center justify-center hover:scale-105 transition-transform shadow-xl shadow-rose-500/20 group"
                      >
                        <Square size={32} className="group-hover:scale-110 transition-transform" />
                      </button>
                    ) : audioUrl ? (
                      <div className="flex gap-4">
                        <button
                          onClick={resetRecording}
                          className="px-6 py-3 border border-[#1A1A1A]/10 rounded-full flex items-center gap-2 text-sm font-bold uppercase tracking-widest hover:bg-[#F9F9F7] transition-colors"
                        >
                          <RotateCcw size={18} />
                          Descartar
                        </button>
                        <button
                          onClick={evaluateReading}
                          disabled={isEvaluating}
                          className="px-10 py-3 bg-[#5A5A40] text-white rounded-full flex items-center gap-2 text-sm font-bold uppercase tracking-widest hover:scale-105 transition-all shadow-xl shadow-[#5A5A40]/20 disabled:opacity-50 disabled:scale-100"
                        >
                          {isEvaluating ? (
                            <>
                              <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                              Analisando...
                            </>
                          ) : (
                            <>
                              <Play size={18} fill="currentColor" />
                              Analisar Leitura
                            </>
                          )}
                        </button>
                      </div>
                    ) : (
                      <div className="flex gap-4">
                        <button
                          onClick={handleNextStage}
                          className="px-10 py-4 bg-[#5A5A40] text-white rounded-full flex items-center gap-2 text-sm font-bold uppercase tracking-widest hover:scale-105 transition-all shadow-xl"
                        >
                          {currentStageIndex === stages.length - 1 ? 'Ver Resultado Final' : 'Próxima Etapa'}
                        </button>
                      </div>
                    )}
                  </div>
                </motion.section>

                {/* Individual Stage Result (if exists) */}
                {stageResults[currentStageIndex] && (
                  <motion.div 
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="space-y-6"
                  >
                    <div className="bg-white rounded-[32px] p-8 shadow-sm border border-black/5">
                      <div className="flex items-center justify-between mb-8">
                        <h3 className="text-xs font-bold uppercase tracking-widest text-[#5A5A40]">Análise da Etapa</h3>
                        <div className="flex items-center gap-4">
                          <div className="text-right">
                             <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Precisão</p>
                             <p className="text-xl font-mono">
                               {Math.round((stageResults[currentStageIndex]!.resumo_erros.total_palavras_lidas_corretas / stageResults[currentStageIndex]!.resumo_erros.total_palavras_referencia) * 100)}%
                             </p>
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-3 leading-relaxed mb-8">
                        {stageResults[currentStageIndex]!.analise_por_palavra.map((word, idx) => (
                          <div 
                            key={idx} 
                            className={`group relative px-2 py-1 rounded-lg border cursor-help transition-all ${getStatusColor(word.status)}`}
                          >
                            <span className="text-lg font-serif">
                              {word.palavra_referencia || word.palavra_lida_transcrita}
                            </span>
                            <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 w-48 bg-[#1A1A1A] text-white p-3 rounded-xl text-xs opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all z-10 shadow-xl pointer-events-none">
                              <p className="font-bold mb-1 opacity-50 uppercase text-[8px]">{word.status}</p>
                              <p>{word.detalhes_erro || 'Palavra lida corretamente'}</p>
                            </div>
                          </div>
                        ))}
                      </div>

                      <div className="bg-[#F9F9F7] p-6 rounded-2xl border border-black/5">
                        <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400 mb-2">Transcrição Detectada</p>
                        <p className="font-serif italic text-slate-600">"{stageResults[currentStageIndex]!.transcricao_completa}"</p>
                      </div>
                    </div>
                  </motion.div>
                )}
              </>
            ) : (
              // Final Consolidated Result View
              <motion.div 
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                className="space-y-8"
              >
                {/* Level Display */}
                <div 
                  className={`p-12 rounded-[48px] shadow-2xl flex flex-col items-center justify-center text-center gap-6 ${getLevelColor(calculateFinalClassification())}`}
                >
                  <div className="w-24 h-24 bg-white/20 rounded-full flex items-center justify-center backdrop-blur-md">
                    <CheckCircle2 size={56} />
                  </div>
                  <div>
                    <p className="text-sm font-black uppercase tracking-[0.4em] opacity-80 mb-3">Nível de Proficiência Consolidado</p>
                    <h2 className="text-6xl font-serif font-bold tracking-tight mb-4">{calculateFinalClassification()}</h2>
                    <p className="max-w-md text-white/80 leading-relaxed font-medium">
                      O aluno completou todas as 3 etapas de avaliação bilingue. O sistema LIRA Voice AI calculou este nível com base em precisão, fluência e gravidade dos erros detectados.
                    </p>
                  </div>
                  <div className="flex flex-col sm:flex-row gap-4 mt-4">
                    <button 
                      onClick={saveEvaluationResult}
                      className="flex-1 px-8 py-4 bg-white text-emerald-600 rounded-full font-black uppercase tracking-widest text-xs hover:scale-105 transition-all shadow-xl shadow-black/10 flex items-center justify-center gap-2"
                    >
                      <CheckCircle2 size={18} />
                      Salvar e Finalizar Simulado {currentSimCycle}
                    </button>
                    <button 
                      onClick={resetAll}
                      className="px-8 py-4 bg-white/20 text-white rounded-full font-bold uppercase tracking-widest text-xs hover:bg-white/30 transition-all"
                    >
                      Nova Avaliação
                    </button>
                  </div>
                </div>

                {/* Consolidated metrics */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  {stageResults.map((res, idx) => (
                    <div key={idx} className="bg-white p-8 rounded-[32px] border border-black/5 shadow-sm">
                      <h4 className="text-xs font-black uppercase tracking-widest text-[#5A5A40] mb-4">Etapa {idx + 1}: {stages[idx].name}</h4>
                      <div className="space-y-4">
                        <div className="flex justify-between items-center">
                          <span className="text-sm text-slate-500 font-medium">Precisão</span>
                          <span className="text-lg font-mono font-bold">
                            {res ? Math.round((res.resumo_erros.total_palavras_lidas_corretas / res.resumo_erros.total_palavras_referencia) * 100) : 0}%
                          </span>
                        </div>
                        <div className="flex justify-between items-center">
                          <span className="text-sm text-slate-500 font-medium">Erros Totais</span>
                          <span className="text-lg font-mono font-bold text-rose-500">{res?.resumo_erros.total_erros || 0}</span>
                        </div>
                        <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
                          <div 
                            className="bg-emerald-500 h-full transition-all duration-1000" 
                            style={{ width: `${res ? (res.resumo_erros.total_palavras_lidas_corretas / res.resumo_erros.total_palavras_referencia) * 100 : 0}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Disclaimer / Info */}
                <div className="bg-white/50 border border-black/5 rounded-[32px] p-8 text-center">
                   <p className="text-xs text-slate-400 font-medium max-w-lg mx-auto">
                     Esta classificação é gerada automaticamente por inteligência artificial baseada em parâmetros pedagógicos. Recomendamos a revisão dos educadores para intervenções específicas.
                   </p>
                </div>
              </motion.div>
            )
           ) : (
             /* NEUROSPOT MODULE UI */
             <div className="space-y-8">
               <motion.section 
                initial={{ opacity: 0, scale: 0.98 }}
                animate={{ opacity: 1, scale: 1 }}
                className="bg-white rounded-[32px] p-8 shadow-sm border border-black/5"
               >
                 <div className="mb-6">
                    <h3 className="text-xl font-serif font-bold mb-1">Módulo NeuroSpot</h3>
                    <p className="text-sm text-slate-500">Detector de palavras-alvo. Os itens selecionados abaixo serão os únicos monitorados pelo sistema.</p>
                 </div>
                 
                 <div className="grid grid-cols-2 sm:grid-cols-4 gap-6">
                   {neuroSpotTargets.length > 0 ? (
                     allAvailableTargets.filter(t => neuroSpotTargets.includes(t.id)).map((target) => (
                       <div
                         key={target.id}
                         className="p-6 rounded-[24px] border border-[#5A5A40]/20 bg-[#5A5A40]/5 flex flex-col items-center gap-4 shadow-sm"
                       >
                         <div className="w-20 h-20 bg-white rounded-2xl flex items-center justify-center shadow-sm overflow-hidden border border-black/5">
                            {target.emoji ? (
                              <span className="text-5xl">{target.emoji}</span>
                            ) : (
                              <img src={target.imageUrl} alt={target.word} className="w-full h-full object-cover" />
                            )}
                         </div>
                         <span className="text-xs font-black uppercase tracking-widest text-[#5A5A40] text-center">{getTargetWord(target, selectedLanguage)}</span>
                       </div>
                     ))
                   ) : (
                     <div className="col-span-full py-12 text-center bg-slate-50 rounded-3xl border border-dashed border-slate-200">
                       <p className="text-sm font-bold text-slate-400 uppercase tracking-widest">Nenhuma figura selecionada no painel esquerdo</p>
                     </div>
                   )}
                 </div>
               </motion.section>

               <motion.section 
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.1 }}
                  className="bg-white rounded-[32px] p-8 shadow-sm border border-black/5 flex flex-col items-center justify-center min-h-[300px] relative overflow-hidden"
                >
                  <div className="mb-8 text-center">
                    {isRecording ? (
                      <div className="flex flex-col items-center gap-2">
                        <div className="w-4 h-4 bg-rose-500 rounded-full animate-ping mb-2" />
                        <span className="text-4xl font-mono font-medium tracking-tighter">{formatTime(timer)}</span>
                        <p className="text-sm font-medium text-slate-500">Gravando fala do aluno...</p>
                      </div>
                    ) : audioUrl ? (
                      <div className="flex flex-col items-center gap-4">
                        <div className="bg-[#F9F9F7] p-6 rounded-2xl border border-black/5 w-full max-w-sm">
                          <audio src={audioUrl} controls className="w-full h-10" />
                        </div>
                        <p className="text-sm font-medium text-slate-500">Áudio pronto para identificação</p>
                      </div>
                    ) : (
                      <div className="flex flex-col items-center gap-4">
                        <div className="w-20 h-20 bg-[#F9F9F7] rounded-full flex items-center justify-center text-[#5A5A40]/30">
                          <Mic size={40} />
                        </div>
                        <p className="text-sm font-bold uppercase tracking-widest text-slate-400">Pressione para iniciar a detecção</p>
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-4">
                    {!isRecording && !audioUrl ? (
                      <button
                        onClick={startRecording}
                        className="w-20 h-20 bg-[#5A5A40] text-white rounded-full flex items-center justify-center hover:scale-105 transition-transform shadow-xl shadow-[#5A5A40]/20 group"
                      >
                        <Mic size={32} className="group-hover:scale-110 transition-transform" />
                      </button>
                    ) : isRecording ? (
                      <button
                        onClick={stopRecording}
                        className="w-20 h-20 bg-rose-500 text-white rounded-full flex items-center justify-center hover:scale-105 transition-transform shadow-xl shadow-rose-500/20 group"
                      >
                        <Square size={32} className="group-hover:scale-110 transition-transform" />
                      </button>
                    ) : (
                      <div className="flex gap-4">
                        <button
                          onClick={resetRecording}
                          className="px-6 py-3 border border-[#1A1A1A]/10 rounded-full flex items-center gap-2 text-sm font-bold uppercase tracking-widest hover:bg-[#F9F9F7] transition-colors"
                        >
                          <RotateCcw size={18} />
                          Descartar
                        </button>
                        <button
                          onClick={evaluateNeuroSpot}
                          disabled={isEvaluating}
                          className="px-10 py-3 bg-[#5A5A40] text-white rounded-full flex items-center gap-2 text-sm font-bold uppercase tracking-widest hover:scale-105 transition-all shadow-xl shadow-[#5A5A40]/20 disabled:opacity-50 disabled:scale-100"
                        >
                          {isEvaluating ? (
                            <>
                              <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                              Detectando...
                            </>
                          ) : (
                            <>
                              <Play size={18} fill="currentColor" />
                              Iniciar Análise
                            </>
                          )}
                        </button>
                      </div>
                    )}
                  </div>
                </motion.section>

                {/* NEUROSPOT RESULTS display */}
                {neuroSpotResult && (
                   <motion.div 
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="space-y-6"
                   >
                     <div className="bg-white rounded-[32px] p-8 shadow-sm border border-black/5">
                        <div className="flex items-center justify-between mb-8">
                          <h3 className="text-xs font-black uppercase tracking-widest text-[#5A5A40]">Relatório de Reconhecimento</h3>
                          <div className="flex items-center gap-2 px-3 py-1 bg-emerald-50 text-emerald-600 rounded-full text-[10px] font-bold">
                            <CheckCircle2 size={12} />
                            {neuroSpotResult.resumo_deteccao.total_palavras_detectadas_com_sucesso} palavras identificadas
                          </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                          <div className="space-y-4">
                            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Ocorrências Detectadas</p>
                            <div className="space-y-2">
                              {neuroSpotResult.palavras_reconhecidas.length > 0 ? (
                                neuroSpotResult.palavras_reconhecidas.map((match, idx) => (
                                  <div key={idx} className="flex items-center justify-between p-3 bg-[#F9F9F7] rounded-xl border border-black/5">
                                    <div className="flex items-center gap-3">
                                      <div className="w-8 h-8 rounded-full bg-[#5A5A40]/10 flex items-center justify-center overflow-hidden">
                                        {(() => {
                                          const t = allAvailableTargets.find(item => 
                                            item.word.toLowerCase() === match.palavra.toLowerCase() ||
                                            (item.wordEn && item.wordEn.toLowerCase() === match.palavra.toLowerCase()) ||
                                            (item.wordEs && item.wordEs.toLowerCase() === match.palavra.toLowerCase())
                                          );
                                          if (t?.emoji) return <span className="text-lg">{t.emoji}</span>;
                                          if (t?.imageUrl) return <img src={t.imageUrl} alt="" className="w-full h-full object-cover" />;
                                          return <span className="text-lg text-[#5A5A40]">🗣️</span>;
                                        })()}
                                      </div>
                                      <div>
                                        <p className="text-sm font-bold capitalize">{match.palavra}</p>
                                        <p className="text-[10px] text-slate-500">Confiança: {Math.round(match.confianca * 100)}%</p>
                                      </div>
                                    </div>
                                    <span className="text-[10px] font-mono text-slate-400">
                                      {match.timestamp_inicio_ms ? `${(match.timestamp_inicio_ms/1000).toFixed(1)}s` : ''}
                                    </span>
                                  </div>
                                ))
                              ) : (
                                <div className="text-center py-6 text-slate-400 italic text-sm">Nenhuma palavra-alvo identificada.</div>
                              )}
                            </div>
                          </div>

                          <div className="space-y-6">
                            <div>
                               <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-4">Resumo por Alvo</p>
                               <div className="space-y-3">
                                 {Object.entries(neuroSpotResult.resumo_deteccao?.palavras_detectadas_por_tipo || {}).map(([word, count]) => (
                                   <div key={word} className="flex items-center gap-3">
                                      <div className={`w-2 h-2 rounded-full ${(count as number) > 0 ? 'bg-emerald-500' : 'bg-slate-200'}`} />
                                      <span className="text-xs font-bold capitalize w-20">{word}:</span>
                                      <div className="flex-1 bg-slate-100 h-1.5 rounded-full overflow-hidden">
                                        <div className="bg-[#5A5A40] h-full" style={{ width: `${Math.min((count as number) * 25, 100)}%` }} />
                                      </div>
                                      <span className="text-xs font-mono text-slate-500">{count as number}x</span>
                                   </div>
                                 ))}
                               </div>
                            </div>

                            <div className="p-4 bg-slate-50 rounded-2xl border border-dashed border-slate-200">
                              <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-2 flex items-center gap-2">
                                <AlertCircle size={12} /> Observações
                              </p>
                              <p className="text-xs text-slate-600 leading-relaxed italic">
                                "{neuroSpotResult.observacoes_adicionais}"
                              </p>
                            </div>
                          </div>
                        </div>
                     </div>

                     {/* Dynamic Ethical Amparo and Stimulus Support Level Classification (LBI & LGPD compliance) */}
                     <NeuroSpotClassification
                       totalWords={neuroSpotResult.resumo_deteccao.total_palavras_alvo_esperadas}
                       detectedCount={neuroSpotResult.resumo_deteccao.total_palavras_detectadas_com_sucesso}
                       studentName={selectedStudent?.name}
                       language="pt"
                     />
                   </motion.div>
                )}
             </div>
           )}
          </div>
        </div>

        {/* Floating Error Bar */}
        <AnimatePresence>
          {error && (
            <motion.div 
              initial={{ opacity: 0, y: 50 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 50 }}
              className="fixed bottom-24 left-1/2 -translate-x-1/2 z-50 w-full max-w-md px-4"
            >
              <div className="bg-rose-600 text-white p-4 rounded-2xl shadow-2xl flex items-center gap-3">
                <AlertCircle size={20} />
                <p className="text-sm font-bold flex-1">{error}</p>
                <button onClick={() => setError(null)} className="p-1 hover:bg-white/20 rounded">
                  <RotateCcw size={16} />
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </main>
    )}

      {/* Footer Branding */}
      <footer className="w-full bg-white border-t border-slate-200 mt-8 py-6 print:hidden relative overflow-hidden">
        {/* Subtle background pattern */}
        <div className="absolute inset-0 opacity-[0.03] pointer-events-none">
          <div className="absolute inset-0" style={{ backgroundImage: 'radial-gradient(#1A1A1A 1px, transparent 1px)', backgroundSize: '24px 24px' }}></div>
        </div>

        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
          <div className="grid grid-cols-1 md:grid-cols-[1fr_2fr_1fr] gap-8 items-center">
            <div className="flex items-center justify-center md:justify-start">
              <img 
                alt="Altbit Logo" 
                className="h-12 w-auto object-contain opacity-95 transition-all hover:scale-105" 
                referrerPolicy="no-referrer" 
                src="/logoaltbit.jpeg" 
              />
            </div>
            
            <div className="text-center space-y-2">
              <div className="flex flex-col items-center gap-1">
                <span className="px-2 py-0.5 bg-slate-100 rounded-full text-[9px] font-black text-slate-500 uppercase tracking-[0.2em]">
                  LIRA Voice AI
                </span>
                <p className="text-[10px] font-bold text-slate-500 uppercase tracking-[0.1em] leading-relaxed max-w-sm">
                  Artificial Intelligence for Bilingual Reading Assessment and Pedagogical Intervention.
                </p>
              </div>
              <div className="h-px w-12 bg-slate-200 mx-auto"></div>
              <p className="text-[9px] font-black text-slate-400 uppercase tracking-[0.25em]">
                Developed by HENRIQUE MORAIS © 2026 - vPlus
              </p>
            </div>

            <div className="flex items-center justify-center md:justify-end">
              <img 
                alt="HCC Logo" 
                className="h-10 w-auto object-contain opacity-95 transition-all hover:scale-105 grayscale hover:grayscale-0" 
                referrerPolicy="no-referrer"
                src="/logo_empresa.png" 
              />
            </div>
          </div>
        </div>
      </footer>

      {/* Language Transition Confirmation Modal */}
      <AnimatePresence>
        {pendingLanguageChange && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[9999] flex items-center justify-center p-4 font-sans"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 15 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 15 }}
              className="bg-white rounded-[32px] p-8 md:p-10 max-w-md w-full border border-slate-100 shadow-2xl relative overflow-hidden text-center space-y-6"
            >
              {/* Upper decorative color stripe */}
              <div className="absolute top-0 inset-x-0 h-1.5 bg-gradient-to-r from-[#5A5A40] via-amber-400 to-[#5A5A40]" />
              
              {/* Globe/Language icon and flags badge */}
              <div className="mx-auto w-16 h-16 bg-[#5A5A40]/10 rounded-full flex items-center justify-center text-[#5A5A40] mb-2">
                <Globe size={32} className="animate-pulse" />
              </div>

              <div className="space-y-2">
                <h3 className="text-xl font-black text-slate-900 uppercase tracking-tight">
                  {pendingLanguageChange === 'es' 
                    ? 'Confirmar Alteração de Idioma' 
                    : 'Confirm Language Change'}
                </h3>
                <p className="text-sm font-bold text-slate-500 max-w-sm mx-auto leading-relaxed">
                  {pendingLanguageChange === 'es'
                    ? 'Deseja realmente alterar o idioma do sistema para Espanhol?'
                    : 'Do you really want to change the system language to English?'}
                </p>
                <p className="text-[11px] text-slate-400 max-w-xs mx-auto">
                  {pendingLanguageChange === 'es'
                    ? 'A interface será traduzida e as avaliações de áudio do LIRA serão ajustadas para o idioma Espanhol.'
                    : 'The interface will be translated and LIRA audio evaluations will be adjusted for English.'}
                </p>
              </div>

              {/* Flags Preview row */}
              <div className="flex items-center justify-center gap-6 py-2 bg-slate-50 rounded-2xl p-4 border border-slate-150">
                <div className="flex flex-col items-center gap-1">
                  <img 
                    src="/usuk.png" 
                    alt="USA UK Flag" 
                    className={`w-12 h-8 object-cover rounded-md border shadow-sm ${selectedLanguage === 'en' ? 'opacity-100 border-[#5A5A40] scale-105 ring-2 ring-[#5A5A40]/20' : 'opacity-40'}`}
                    referrerPolicy="no-referrer"
                  />
                  <span className="text-[9px] font-black uppercase text-slate-500">English</span>
                </div>
                <div className="text-slate-300 text-lg font-black">➔</div>
                <div className="flex flex-col items-center gap-1 font-sans">
                  <img 
                    src="/esp.png" 
                    alt="Spain Flag" 
                    className={`w-12 h-8 object-cover rounded-md border shadow-sm ${selectedLanguage === 'es' || pendingLanguageChange === 'es' ? 'opacity-100 border-[#5A5A40] scale-105 ring-2 ring-[#5A5A40]/20' : 'opacity-40'}`}
                    referrerPolicy="no-referrer"
                  />
                  <span className="text-[9px] font-black uppercase text-slate-500">Español</span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4 pt-2">
                <button
                  id="confirm-lang-cancel"
                  onClick={() => setPendingLanguageChange(null)}
                  className="py-3.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-2xl font-black text-xs uppercase tracking-widest transition-all cursor-pointer"
                >
                  {pendingLanguageChange === 'es' ? 'Cancelar' : 'Cancel'}
                </button>
                <button
                  id="confirm-lang-confirm"
                  onClick={() => {
                    if (pendingLanguageChange) {
                      setSelectedLanguage(pendingLanguageChange);
                      setPendingLanguageChange(null);
                    }
                  }}
                  className="py-3.5 bg-[#5A5A40] hover:bg-[#4E4E37] text-white rounded-2xl font-black text-xs uppercase tracking-widest shadow-lg shadow-[#5A5A40]/20 transition-all cursor-pointer"
                >
                  {pendingLanguageChange === 'es' ? 'Confirmar' : 'Confirm'}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
