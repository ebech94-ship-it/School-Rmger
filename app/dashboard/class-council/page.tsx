
"use client";

import { useEffect, useMemo, useState } from "react";
import {
  calculateSubjectResult,
  type AssessmentDefinition,
  type AssessmentMark,
} from "@/lib/results-calculation";
import { onAuthStateChanged } from "firebase/auth";
import {
  collection,
  doc,
  getDoc,
  getDocs,
  serverTimestamp,
  setDoc,
} from "firebase/firestore";
import { auth, db } from "@/lib/firebase";
import { useRouter } from "next/navigation";

type AcademicYear = { id: string; name: string; isActive: boolean };
type Term = { id: string; name: string; order: number; status: string };
type SchoolClass = {
  id: string;
  name: string;
  level: string;
  department: string;
  stream: string;
  status: string;
};
type Student = {
  id: string;
  admissionNumber: string;
  fullName: string;
  gender: string;
  status: string;
};
type Enrollment = {
  id: string;
  studentId: string;
  classId: string;
  className: string;
  status: string;
};
type TeacherAssignment = {
  id: string;
  teacherId: string;
  teacherName: string;
  academicYearId: string;
  classId: string;
  className: string;
  subjectId: string;
  subjectName: string;
  status: string;
};
type Subject = {
  id: string;
  name: string;
  category: string;
  status: string;
};

type ClassSubjectConfig = {
  id: string;
  classId: string;
  subjectId: string;
  coefficient: number | null;
  assessments: AssessmentDefinition[];
  status: string;
};

type Mark = {
  id: string;
  studentId: string;
  studentName: string;
  classId: string;
  subjectId: string;
  assessmentMarks?: AssessmentMark[];
  status: string;
};

type CouncilEdit = {
  remark: string;
  decision: string;
  discipline: string;
};

const remarkOptions = [
  "Excellent",
  "Very Good",
  "Good",
  "Fair",
  "Needs Improvement",
  "Poor",
  "Very Poor",
];

const firstSecondTermDecisions = [
  "Passed",
  "Needs Improvement",
  "Failed",
];

const finalTermDecisions = [
  "Promoted",
  "Repeat",
  "Dismissed",
  "Cannot Repeat Again",
];

const disciplineOptions = [
  "Excellent Conduct",
  "Good Conduct",
  "Satisfactory Conduct",
  "Needs Improvement",
  "Poor Conduct",
  "Disciplinary Action Required",
];





function numberOrNull(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value)
    ? value
    : null;
}

function display(value: number | null): string {
  return value === null ? "—" : value.toFixed(2);
}


function positionLabel(position: number | null): string {
  if (position === null) return "—";
  if (position % 100 >= 11 && position % 100 <= 13) {
    return `${position}th`;
  }

  switch (position % 10) {
    case 1:
      return `${position}st`;
    case 2:
      return `${position}nd`;
    case 3:
      return `${position}rd`;
    default:
      return `${position}th`;
  }
}

export default function ClassCouncilPage() {
  const router = useRouter();

  const [loading, setLoading] = useState(true);
  const [dataLoading, setDataLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);

  const [schoolId, setSchoolId] = useState("");
  const [schoolName, setSchoolName] = useState("");
  const [userId, setUserId] = useState("");

  const [academicYears, setAcademicYears] = useState<AcademicYear[]>([]);
  const [terms, setTerms] = useState<Term[]>([]);
  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [assignments, setAssignments] = useState<TeacherAssignment[]>([]);
  const [enrollments, setEnrollments] = useState<Enrollment[]>([]);
  const [marks, setMarks] = useState<Mark[]>([]);
  const [classSubjectConfigs, setClassSubjectConfigs] = useState<
  ClassSubjectConfig[]
>([]);

  const [selectedYear, setSelectedYear] = useState("");
  const [selectedTerm, setSelectedTerm] = useState("");
  const [selectedClass, setSelectedClass] = useState("");

  const [edits, setEdits] = useState<Record<string, CouncilEdit>>({});
  const [generalRemark, setGeneralRemark] = useState("");
  const [showIncompleteOnly, setShowIncompleteOnly] = useState(false);


const [activeTab, setActiveTab] = useState<
  "overview" | "analysis" | "register" | "remarks" | "workflow"
>("overview");
const isFinalTerm =
  terms.length > 0 &&
  selectedTerm === terms[terms.length - 1].id;

const availableDecisions = isFinalTerm
  ? finalTermDecisions
  : firstSecondTermDecisions;
  // Load school records and verify Technical Admin access.
  useEffect(() => {
    let active = true;

    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (!user) {
        router.push("/login");
        return;
      }

      try {
        setLoading(true);
        setError("");

        const profileSnap = await getDoc(doc(db, "users", user.uid));

        if (!profileSnap.exists()) {
          throw new Error("User profile was not found.");
        }

        const profile = profileSnap.data();

        if (
          profile.role !== "technical_admin" ||
          profile.active !== true ||
          !profile.schoolId
        ) {
          throw new Error("You are not authorized to access Class Council.");
        }

        const currentSchoolId = profile.schoolId;
        const schoolSettingsSnap = await getDoc(
  doc(db, "schools", currentSchoolId, "settings", "general")
);

const schoolSettings = schoolSettingsSnap.exists()
  ? schoolSettingsSnap.data()
  : {};

setSchoolName(
  schoolSettings.identity?.schoolName ||
  "GOVERNMENT TECHNICAL HIGH SCHOOL KUMBO"
);

      const [
  yearsSnap,
  classesSnap,
  studentsSnap,
  subjectsSnap,
  assignmentsSnap,
  classSubjectsSnap,
] = await Promise.all([
  getDocs(collection(db, "schools", currentSchoolId, "academicYears")),
  getDocs(collection(db, "schools", currentSchoolId, "classes")),
  getDocs(collection(db, "schools", currentSchoolId, "students")),
  getDocs(collection(db, "schools", currentSchoolId, "subjects")),
  getDocs(
    collection(db, "schools", currentSchoolId, "teacherAssignments")
  ),
  getDocs(
    collection(db, "schools", currentSchoolId, "classSubjects")
  ),

        ]);

        if (!active) return;

        const years = yearsSnap.docs.map((item) => ({
          id: item.id,
          ...item.data(),
        })) as AcademicYear[];

        const loadedClasses = classesSnap.docs.map((item) => ({
          id: item.id,
          ...item.data(),
        })) as SchoolClass[];

        setSchoolId(currentSchoolId);
        setUserId(user.uid);
        setAcademicYears(years);
        setClasses(loadedClasses);
        setStudents(
          studentsSnap.docs.map((item) => ({
            id: item.id,
            ...item.data(),
          })) as Student[]
        );
        setSubjects(
          subjectsSnap.docs.map((item) => ({
            id: item.id,
            ...item.data(),
          })) as Subject[]
        );
        setAssignments(
          assignmentsSnap.docs.map((item) => ({
            id: item.id,
            ...item.data(),
          })) as TeacherAssignment[]
        );
setClassSubjectConfigs(
  classSubjectsSnap.docs.map((item) => ({
    id: item.id,
    ...item.data(),
  })) as ClassSubjectConfig[]
);
        const activeYear = years.find((year) => year.isActive);
        setSelectedYear(activeYear?.id || years[0]?.id || "");
        setSelectedClass(loadedClasses[0]?.id || "");

        if (years.length === 0) {
          setError("No academic year has been created yet.");
        }

        if (loadedClasses.length === 0) {
          setError("No classes have been created for this school.");
        }
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error ? err.message : "Unable to load school data."
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [router]);

  // Load terms for the selected academic year.
  useEffect(() => {
    let active = true;

    async function loadTerms() {
      if (!schoolId || !selectedYear) {
        setTerms([]);
        setSelectedTerm("");
        return;
      }

      try {
        const snapshot = await getDocs(
          collection(
            db,
            "schools",
            schoolId,
            "academicYears",
            selectedYear,
            "terms"
          )
        );

        if (!active) return;

        const loaded = snapshot.docs
          .map((item) => ({
            id: item.id,
            ...item.data(),
          }) as Term)
          .sort((a, b) => a.order - b.order);

        setTerms(loaded);

        const openTerm = loaded.find((term) => term.status === "open");
        setSelectedTerm(openTerm?.id || loaded[0]?.id || "");

        if (loaded.length === 0) {
          setError("No terms have been created for this academic year.");
        }
      } catch {
        if (active) setError("Unable to load academic terms.");
      }
    }

    loadTerms();

    return () => {
      active = false;
    };
  }, [schoolId, selectedYear]);

  // Load enrollments, marks and saved council record.
  useEffect(() => {
    let active = true;

    async function loadClassData() {
      if (!schoolId || !selectedYear || !selectedTerm || !selectedClass) {
        setEnrollments([]);
        setMarks([]);
        setEdits({});
        setGeneralRemark("");
        return;
      }

      try {
        setDataLoading(true);
        setError("");
        setMessage("");
        setHasUnsavedChanges(false);

        const [enrollmentSnap, marksSnap, councilSnap] = await Promise.all([
          getDocs(
            collection(
              db,
              "schools",
              schoolId,
              "academicYears",
              selectedYear,
              "enrollments"
            )
          ),
          getDocs(
            collection(
              db,
              "schools",
              schoolId,
              "academicYears",
              selectedYear,
              "terms",
              selectedTerm,
              "marks"
            )
          ),
          getDoc(
            doc(
              db,
              "schools",
              schoolId,
              "academicYears",
              selectedYear,
              "terms",
              selectedTerm,
              "classCouncils",
              selectedClass
            )
          ),
        ]);

        if (!active) return;

        setEnrollments(
          enrollmentSnap.docs.map((item) => ({
            id: item.id,
            ...item.data(),
          })) as Enrollment[]
        );

        setMarks(
          marksSnap.docs.map((item) => ({
            id: item.id,
            ...item.data(),
          })) as Mark[]
        );

        if (councilSnap.exists()) {
          const saved = councilSnap.data();
          const savedEdits: Record<string, CouncilEdit> = {};

          if (Array.isArray(saved.students)) {
            saved.students.forEach(
              (student: {
  studentId?: string;
  remark?: string;
  decision?: string;
  discipline?: string;
}) => {
                if (student.studentId) {
                 savedEdits[student.studentId] = {
  remark: student.remark || "",
  decision: student.decision || "",
  discipline: student.discipline || "",
};
                }
              }
            );
          }

          setEdits(savedEdits);
          setGeneralRemark(saved.generalRemark || "");
        } else {
          setEdits({});
          setGeneralRemark("");
        }
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : "Unable to load class council data."
          );
        }
      } finally {
        if (active) setDataLoading(false);
      }
    }

    loadClassData();

    return () => {
      active = false;
    };
  }, [schoolId, selectedYear, selectedTerm, selectedClass]);

  const currentClass = classes.find((item) => item.id === selectedClass);
  const currentYear = academicYears.find((item) => item.id === selectedYear);
  const currentTerm = terms.find((item) => item.id === selectedTerm);

  const classAssignments = useMemo(() => {
    if (!currentClass) return [];

    const filtered = assignments.filter(
      (item) =>
        item.status === "active" &&
        item.academicYearId === selectedYear &&
        item.classId === selectedClass
    );

    return Array.from(
      new Map(filtered.map((item) => [item.subjectId, item])).values()
    );
  }, [assignments, currentClass, selectedYear, selectedClass]);

  const classStudents = useMemo(() => {
    return enrollments
      .filter(
        (enrollment) =>
          enrollment.status === "active" &&
          enrollment.classId === selectedClass
      )
      .map((enrollment) => {
        const student = students.find(
          (item) => item.id === enrollment.studentId
        );

        if (
          !student ||
          ["transferred", "withdrawn", "graduated"].includes(student.status)
        ) {
          return null;
        }

        return {
          ...student,
          classId: enrollment.classId,
          className: enrollment.className,
        };
      })
      .filter(
        (
          student
        ): student is Student & {
          classId: string;
          className: string;
        } => student !== null
      )
      .sort((a, b) => a.fullName.localeCompare(b.fullName));
  }, [enrollments, students, selectedClass]);

  
 
const studentResults = useMemo(() => {
  return classStudents.map((student) => {
    let weightedTotal = 0;
    let coefficientTotal = 0;
    let complete = classAssignments.length > 0;
    const issues: string[] = [];

const subjectBreakdown: {
  subjectName: string;
  assessments: {
    name: string;
    mark: number | null;
    maxMark: number;
  }[];
  subjectAverage: number | null;
  coefficient: number | null;
}[] = [];

    classAssignments.forEach((assignment) => {
      const subject = subjects.find(
        (item) => item.id === assignment.subjectId
      );

      const subjectName =
        subject?.name || assignment.subjectName || "Unknown subject";

      const category = (subject?.category || "").toUpperCase();

      const excludedFromAverage =
        category === "PE" || category === "MANUAL LABOUR";

      const config = classSubjectConfigs.find(
        (item) =>
          item.classId === selectedClass &&
          item.subjectId === assignment.subjectId
      );

      const configuredAssessments = Array.isArray(config?.assessments)
        ? config.assessments
            .filter(
              (assessment) =>
                assessment &&
                typeof assessment.id === "string" &&
                typeof assessment.maxMark === "number" &&
                Number.isFinite(assessment.maxMark) &&
                assessment.maxMark > 0
            )
            .slice()
            .sort((a, b) => a.order - b.order)
        : [];

      const mark = marks.find(
        (item) =>
          item.studentId === student.id &&
          item.subjectId === assignment.subjectId &&
          item.classId === selectedClass
      );

      if (!config || configuredAssessments.length === 0) {
        complete = false;
        issues.push(`${subjectName}: assessment configuration missing`);
        return;
      }

      if (!mark) {
        complete = false;
        issues.push(`${subjectName}: marks not entered`);
        return;
      }

      // Finalization is separate from mark calculation.
      if (mark.status !== "finalized") {
        complete = false;
        issues.push(`${subjectName}: marks entered — awaiting finalization`);
      }

      const assessmentMarks: AssessmentMark[] = Array.isArray(
        mark.assessmentMarks
      )
        ? mark.assessmentMarks
        : [];

      const result = calculateSubjectResult(
        assessmentMarks,
        configuredAssessments
      );

subjectBreakdown.push({
  subjectName,
  assessments: configuredAssessments.map((assessment) => {
    const entry = assessmentMarks.find(
      (item) => item.assessmentId === assessment.id
    );

    return {
      name: assessment.name,
      mark: numberOrNull(entry?.mark),
      maxMark: assessment.maxMark,
    };
  }),
  subjectAverage:
    result.percentage === null
      ? null
      : Number((result.percentage / 5).toFixed(2)),
  coefficient: numberOrNull(config.coefficient),
});
      if (!result.complete || result.percentage === null) {
        complete = false;
        issues.push(`${subjectName}: assessment marks incomplete`);
        return;
      }

      if (excludedFromAverage) return;

      const coefficient = numberOrNull(config.coefficient);

      if (coefficient === null || coefficient <= 0) {
        complete = false;
        issues.push(`${subjectName}: coefficient needs attention`);
        return;
      }

      weightedTotal += (result.percentage / 5) * coefficient;
      coefficientTotal += coefficient;
    });

    if (classAssignments.length === 0) {
      issues.push("No active teacher subject assignments found");
    }

    if (coefficientTotal === 0) {
      complete = false;

      if (classAssignments.length > 0 && issues.length === 0) {
        issues.push("No academic subject coefficients available");
      }
    }

    // Show a provisional average from available complete subjects.
    const average =
      coefficientTotal > 0
        ? Number((weightedTotal / coefficientTotal).toFixed(2))
        : null;

    return {
      ...student,
      average,
      complete: complete && average !== null,
      issues,
        subjectBreakdown,
    };
  });
}, [
  classStudents,
  classAssignments,
  subjects,
  classSubjectConfigs,
  marks,
  selectedClass,
]);


  const ranking = useMemo(() => {
    return studentResults
      .filter(
        (student): student is typeof student & { average: number } =>
          student.average !== null
      )
      .sort((a, b) => b.average - a.average);
  }, [studentResults]);

  const rankedStudents = useMemo(() => {
    return studentResults
      .map((student) => ({
        ...student,
        position:
          student.average === null
            ? null
            : ranking.findIndex((item) => item.id === student.id) + 1,
      }))
      .sort((a, b) => {
        if (a.average === null && b.average === null) {
          return a.fullName.localeCompare(b.fullName);
        }
        if (a.average === null) return 1;
        if (b.average === null) return -1;
        return b.average - a.average;
      });
  }, [studentResults, ranking]);

  const classAverage =
    ranking.length > 0
      ? ranking.reduce((sum, student) => sum + student.average, 0) /
        ranking.length
      : null;


  const assessedStudents = studentResults.filter(
    (student) => student.average !== null
  );

  const passedStudents = assessedStudents.filter(
    (student) => student.average! >= 10
  );

  const failedStudents = assessedStudents.filter(
    (student) => student.average! < 10
  );

  const genderStats = [
    { label: "Boys", gender: "Male" },
    { label: "Girls", gender: "Female" },
  ].map(({ label, gender }) => {
    const group = studentResults.filter(
      (student) => student.gender === gender
    );

    const assessed = group.filter(
      (student) => student.average !== null
    );

    const passed = assessed.filter(
      (student) => student.average! >= 10
    ).length;

    const failed = assessed.length - passed;

    return {
      label,
      enrolled: group.length,
      assessed: assessed.length,
      passed,
      passRate: assessed.length
        ? (passed / assessed.length) * 100
        : 0,
      failed,
      failRate: assessed.length
        ? (failed / assessed.length) * 100
        : 0,
      pending: group.length - assessed.length,
    };
  });

  const topFive = ranking.slice(0, 5);
 const bottomFive = [...ranking].slice(-5).reverse();

  const subjectStats = classAssignments
    .map((assignment) => {
      const subjectResults = studentResults
        .map((student) =>
          student.subjectBreakdown.find(
            (item) => item.subjectName === assignment.subjectName
          )
        )
        .filter(
          (item) => item?.subjectAverage !== null &&
            item?.subjectAverage !== undefined
        );

      const average = subjectResults.length
        ? subjectResults.reduce(
            (sum, item) => sum + item!.subjectAverage!,
            0
          ) / subjectResults.length
        : null;

      const failures = subjectResults.filter(
        (item) => item!.subjectAverage! < 10
      ).length;

      return {
        name: assignment.subjectName,
        average,
        failures,
        failureRate: subjectResults.length
          ? (failures / subjectResults.length) * 100
          : 0,
        assessed: subjectResults.length,
      };
    })
    .filter((subject) => subject.average !== null)
    .sort((a, b) => b.average! - a.average!);

  const bestTwoSubjects = subjectStats.slice(0, 2);
  const weakestTwoSubjects = [...subjectStats].reverse().slice(0, 2);

  const pendingStudents = studentResults.filter(
    (student) => student.average === null
  );

  const genderNotRecorded = studentResults.filter(
    (student) => !["Male", "Female"].includes(student.gender)
  ).length;


  const incompleteStudents = studentResults.filter(
    (student) => !student.complete
  );

  const allResultsFinalized =
    studentResults.length > 0 &&
    studentResults.every((student) => student.complete);

  const displayedStudents = showIncompleteOnly
    ? rankedStudents.filter((student) => !student.complete)
    : rankedStudents;

  function updateStudent(
    studentId: string,
    field: keyof CouncilEdit,
    value: string
  ) {
    setEdits((previous) => ({
    ...previous,
    [studentId]: {
      remark: previous[studentId]?.remark || "Good",
      decision: previous[studentId]?.decision || "",
      discipline: previous[studentId]?.discipline || "",
      [field]: value,
    },
  }));

    setMessage("");
    setHasUnsavedChanges(true);
  }

  async function saveCouncil() {
   
    if (!currentClass || !currentYear || !currentTerm) {
      setError("Select an academic year, term and class.");
      return;
    }

    try {
      setSaving(true);
      setError("");
      setMessage("");

   const councilStudents = rankedStudents.map((student) => ({
  studentId: student.id,
  fullName: student.fullName,
  admissionNumber: student.admissionNumber || "",
  gender: student.gender || "",
  average: student.average,
  position: student.position,
  remark: edits[student.id]?.remark || "Good",
  decision: edits[student.id]?.decision || "",
  discipline: edits[student.id]?.discipline || "",
}));

      await setDoc(
        doc(
          db,
          "schools",
          schoolId,
          "academicYears",
          selectedYear,
          "terms",
          selectedTerm,
          "classCouncils",
          selectedClass
        ),
        {
          schoolId,
          academicYearId: selectedYear,
          academicYearName: currentYear.name,
          termId: selectedTerm,
          termName: currentTerm.name,
          classId: selectedClass,
          className: `${currentClass.level} ${currentClass.name}`,
          students: councilStudents,
          generalRemark,
          classAverage,
          studentCount: councilStudents.length,
          status: "saved",
          updatedAt: serverTimestamp(),
          updatedBy: userId,
        },
        { merge: true }
      );

      setMessage("Class Council decisions saved successfully.");
   setHasUnsavedChanges(false);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to save Class Council records."
      );
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <main className="flex min-h-[50vh] items-center justify-center p-8">
        <p className="text-sm text-gray-500">Loading Class Council...</p>
      </main>
    );
  }

  return (
   <main className="min-h-screen space-y-6 bg-slate-50 p-4 pb-28 md:p-8 md:pb-28">
      {/* Page heading */}
<div className="print:hidden">
  <p className="text-xs font-bold uppercase tracking-wider text-blue-700">
    Academic Administration
  </p>
  <h1 className="mt-1 text-2xl font-bold text-slate-900 md:text-3xl">
    Class Council
  </h1>
  <p className="mt-1 text-sm text-slate-500">
    Review finalized results, record decisions and prepare council records.
  </p>
</div>

      {/* Messages */}
      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800 print:hidden">
          <strong>Attention:</strong> {error}
        </div>
      )}

      {message && (
        <div className="rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-800 print:hidden">
          <strong>Saved:</strong> {message}
        </div>
      )}

     

      {/* Selection filters */}
      <section className="grid gap-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm md:grid-cols-3 print:hidden">
        <label className="text-sm font-semibold text-slate-700">
          Academic Year
          <select
            value={selectedYear}
onChange={(event) => {
  if (
    hasUnsavedChanges &&
    !window.confirm("You have unsaved council changes. Continue without saving?")
  ) return;

  setSelectedYear(event.target.value);
}}
            className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white p-2.5 font-normal outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
          >
            {academicYears.map((year) => (
              <option key={year.id} value={year.id}>
                {year.name}{year.isActive ? " (Active)" : ""}
              </option>
            ))}
          </select>
        </label>

        <label className="text-sm font-semibold text-slate-700">
          Term
          <select
            value={selectedTerm}
          onChange={(event) => {
  if (
    hasUnsavedChanges &&
    !window.confirm("You have unsaved council changes. Continue without saving?")
  ) return;

  setSelectedTerm(event.target.value);
}}
            className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white p-2.5 font-normal outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
          >
            {terms.map((term) => (
              <option key={term.id} value={term.id}>
                {term.name}
                {term.status === "open" ? " (Open)" : ""}
              </option>
            ))}
          </select>
        </label>

        <label className="text-sm font-semibold text-slate-700">
          Class
          <select
            value={selectedClass}
           onChange={(event) => {
  if (
    hasUnsavedChanges &&
    !window.confirm("You have unsaved council changes. Continue without saving?")
  ) return;

  setSelectedClass(event.target.value);
}}
            className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white p-2.5 font-normal outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
          >
            {classes.map((schoolClass) => (
              <option key={schoolClass.id} value={schoolClass.id}>
                {schoolClass.name?.toLowerCase().includes(schoolClass.level?.toLowerCase())
  ? schoolClass.name
  : `${schoolClass.level} ${schoolClass.name}`}
              </option>
            ))}
          </select>
        </label>
      </section>

{/* Class Council Tabs */}
<div className="print:hidden mb-6 overflow-x-auto">
  <div className="flex min-w-max gap-2 border-b border-gray-200 pb-2">
    {[
      { id: "overview", label: "Overview" },
      { id: "workflow", label: "Workflow" },
      { id: "analysis", label: "Results Analysis" },
      { id: "register", label: "Council Register" },
      { id: "remarks", label: "General Remarks" },
      
    ].map((tab) => (
      <button
        key={tab.id}
        type="button"
        onClick={() => setActiveTab(tab.id as typeof activeTab)}
        className={`rounded-lg px-4 py-3 text-sm font-semibold transition ${
          activeTab === tab.id
            ? "bg-blue-700 text-white shadow"
            : "bg-gray-100 text-gray-700 hover:bg-gray-200"
        }`}
      >
        {tab.label}
      </button>
    ))}
  </div>
</div>

      {dataLoading && (
        <div className="rounded-lg border border-blue-100 bg-blue-50 p-3 text-sm text-blue-800 print:hidden">
          Loading the selected class records...
        </div>
      )}

         {/* Overview Tab */}
      {activeTab === "overview" && (
        <>
          {/* Summary cards */}
          <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-sm font-medium text-slate-500">
            Enrolled Students
          </p>
          <p className="mt-2 text-3xl font-bold text-slate-900">
            {classStudents.length}
          </p>
          <p className="mt-1 text-xs text-slate-500">Active class enrolments</p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-sm font-medium text-slate-500">
            Students Ranked
          </p>
          <p className="mt-2 text-3xl font-bold text-slate-900">
            {ranking.length}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Students with calculated averages
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-sm font-medium text-slate-500">Class Average</p>
          <p className="mt-2 text-3xl font-bold text-slate-900">
            {display(classAverage)}
            <span className="ml-1 text-base font-medium text-slate-500">
              /20
            </span>
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Based on ranked students
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-sm font-medium text-slate-500">Incomplete Results</p>
          <p className="mt-2 text-3xl font-bold text-slate-900">
            {incompleteStudents.length}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Students requiring attention
          </p>
        </div>
      </section>

     
            </>
      )}

      {/* Statistical Analysis Tab */}
      {activeTab === "analysis" && (
       <section className="print-analysis">
  <div className="mx-auto w-full max-w-5xl">
        {[1, 2].map((copy) => (
        <div
  key={copy}
  className={`analysis-copy relative border border-black bg-white p-3 text-black shadow-sm ${
    copy === 2 ? "hidden print:block" : ""
  }`}
>
            <div className="text-center leading-tight">
              <h2 className="text-sm font-extrabold uppercase">
                {schoolName}
              </h2>
              <h3 className="text-xs font-bold uppercase">
                CLASS PERFORMANCE AND STATISTICAL ANALYSIS
              </h3>
              <p className="text-[9px] font-semibold">
                {currentClass?.level} {currentClass?.name} |
                {currentYear?.name} | {currentTerm?.name}
              </p>
            </div>

            <div className="mt-2 grid grid-cols-4 gap-1 text-center text-[9px]">
              {[
                ["Enrolled", classStudents.length],
                ["Assessed", assessedStudents.length],
                ["Passed", passedStudents.length],
                ["Failed", failedStudents.length],
                ["Class Average", display(classAverage)],
                ["Highest Average", ranking.length ? display(ranking[0].average) : "—"],
                ["Lowest Average", ranking.length ? display(ranking[ranking.length - 1].average) : "—"],
                ["Pending", pendingStudents.length],
              ].map(([label, value]) => (
                <div key={label} className="border border-black p-1">
                  <p className="font-bold">{label}</p>
                  <p className="text-xs font-extrabold">{value}</p>
                </div>
              ))}
            </div>

            <table className="mt-2 w-full border-collapse text-[8px]">
              <thead>
                <tr className="bg-slate-200">
                  <th className="border border-black p-1">Group</th>
                  <th className="border border-black p-1">Enrolled</th>
                  <th className="border border-black p-1">Assessed</th>
                  <th className="border border-black p-1">Passed</th>
                  <th className="border border-black p-1">Pass %</th>
                  <th className="border border-black p-1">Failed</th>
                  <th className="border border-black p-1">Fail %</th>
                  <th className="border border-black p-1">Pending</th>
                </tr>
              </thead>
              <tbody>
                {genderStats.map((item) => (
                  <tr key={item.label}>
                    <td className="border border-black p-1 font-bold">{item.label}</td>
                    <td className="border border-black p-1 text-center">{item.enrolled}</td>
                    <td className="border border-black p-1 text-center">{item.assessed}</td>
                    <td className="border border-black p-1 text-center">{item.passed}</td>
                    <td className="border border-black p-1 text-center">{item.passRate.toFixed(1)}%</td>
                    <td className="border border-black p-1 text-center">{item.failed}</td>
                    <td className="border border-black p-1 text-center">{item.failRate.toFixed(1)}%</td>
                    <td className="border border-black p-1 text-center">{item.pending}</td>
                  </tr>
                ))}
                <tr className="font-bold">
                  <td className="border border-black p-1">Total</td>
                  <td className="border border-black p-1 text-center">{classStudents.length}</td>
                  <td className="border border-black p-1 text-center">{assessedStudents.length}</td>
                  <td className="border border-black p-1 text-center">{passedStudents.length}</td>
                  <td className="border border-black p-1 text-center">
                    {assessedStudents.length ? (passedStudents.length / assessedStudents.length * 100).toFixed(1) : "0.0"}%
                  </td>
                  <td className="border border-black p-1 text-center">{failedStudents.length}</td>
                  <td className="border border-black p-1 text-center">
                    {assessedStudents.length ? (failedStudents.length / assessedStudents.length * 100).toFixed(1) : "0.0"}%
                  </td>
                  <td className="border border-black p-1 text-center">{pendingStudents.length}</td>
                </tr>
              </tbody>
            </table>

<div className="mt-2 grid grid-cols-4 gap-2 text-[8px]">
  <div className="min-w-0">
    <p className="mb-1 font-extrabold uppercase">Top 5 Students</p>
    {topFive.map((student, index) => (
      <p key={student.id}>
        {index + 1}. {student.fullName} — {display(student.average)}/20
      </p>
    ))}
  </div>

  <div className="min-w-0">
    <p className="mb-1 font-extrabold uppercase">Bottom 5 Students</p>
    {bottomFive.map((student, index) => (
      <p key={student.id}>
        {index + 1}. {student.fullName} — {display(student.average)}/20
      </p>
    ))}
  </div>

  <div className="min-w-0">
    <p className="mb-1 font-extrabold uppercase">Best 2 Subjects</p>
    {bestTwoSubjects.map((subject) => (
      <p key={subject.name}>
        {subject.name}: {display(subject.average)}/20
      </p>
    ))}
  </div>

  <div className="min-w-0">
    <p className="mb-1 font-extrabold uppercase">Weakest 2 Subjects</p>
    {weakestTwoSubjects.map((subject) => (
      <p key={subject.name}>
        {subject.name}: {display(subject.average)}/20
        {" "}({subject.failureRate.toFixed(1)}% failed)
      </p>
    ))}
  </div>
</div>


            <div className="mt-2 flex justify-between text-[8px]">
              <span>Gender not recorded: {genderNotRecorded}</span>
              <span>Class Master: __________________</span>
              <span>Principal: __________________</span>
            </div>
       <p className="absolute bottom-1 left-0 w-full text-center text-[7px] font-medium italic tracking-wide text-gray-600">
  GodSpeed Technologies | Smart School Management
</p>
          </div>
              ))}
        </div>
        </section>
      )}


           {activeTab === "overview" && (
        <>
      {/* Completion status */}
      <section
        className={`rounded-xl border p-4 print:hidden ${
          allResultsFinalized
            ? "border-green-200 bg-green-50"
            : "border-amber-200 bg-amber-50"
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2
              className={`font-bold ${
                allResultsFinalized ? "text-green-900" : "text-amber-900"
              }`}
            >
              {allResultsFinalized
  ? "All subject results are finalized"
  : "Some subject results still need attention"}
            </h2>
            <p
              className={`mt-1 text-sm ${
                allResultsFinalized ? "text-green-800" : "text-amber-800"
              }`}
            >
             {allResultsFinalized
  ? "All assigned subject results are complete. You can record and save council decisions."
  : "Some subjects or marks are missing or not finalized. You can still record and save council decisions. Outstanding results remain clearly flagged."}
            </p>
          </div>

          <span
            className={`rounded-full px-3 py-1 text-xs font-bold ${
              allResultsFinalized
                ? "bg-green-100 text-green-800"
                : "bg-amber-100 text-amber-800"
            }`}
          >
           {allResultsFinalized ? "ALL COMPLETE" : "INCOMPLETE — ACTIONS AVAILABLE"}
          </span>
        </div>

        {!allResultsFinalized && classStudents.length > 0 && (
          <button
            onClick={() => setShowIncompleteOnly((value) => !value)}
            className="mt-3 rounded-lg border border-amber-300 bg-white px-3 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-100"
          >
            {showIncompleteOnly
              ? "Show all students"
              : `Show incomplete students (${incompleteStudents.length})`}
          </button>
        )}
      </section>
  </>
)}

           {/* Council Register Tab */}
      {activeTab === "register" && (
        <>
      {/* Council register */}
      {classStudents.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center">
          <h2 className="font-bold text-slate-800">No enrolled students</h2>
          <p className="mt-2 text-sm text-slate-500">
            No active students were found in this class for the selected
            academic year.
          </p>
        </div>
      ) : (
        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 p-4">
            <div>
              <h2 className="font-bold text-slate-900">
                {currentClass?.level} {currentClass?.name} — Council Register
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                {currentYear?.name} · {currentTerm?.name}
              </p>
            </div>

            <p className="text-xs text-slate-500">
              {displayedStudents.length} of {classStudents.length} students
              displayed
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[1050px] text-left text-sm">
              <thead className="bg-slate-100 text-xs uppercase tracking-wide text-slate-600">
                <tr>
                  <th className="p-3">No.</th>
                  <th className="p-3">Student</th>
                  <th className="p-3">Admission No.</th>
                  <th className="p-3">Average /20</th>
                  <th className="p-3">Position</th>
                  <th className="p-3">Class Remark</th>
                  <th className="p-3">Decision</th>
                  <th className="p-3">Discipline / Conduct</th>
                  <th className="p-3">Result Status</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-100">
                {displayedStudents.map((student, index) => (
                  <tr
                    key={student.id}
                    className={`align-middle hover:bg-slate-50 ${
                      !student.complete ? "bg-amber-50/40" : ""
                    }`}
                  >
                    <td className="p-3 text-slate-500">{index + 1}</td>

                    <td className="p-3">
                      <p className="font-semibold text-slate-900">
                        {student.fullName}
                      </p>
                      <p className="text-xs text-slate-500">
                       {student.gender === "Male"
  ? "Boy"
  : student.gender === "Female"
    ? "Girl"
    : "Not recorded"}
                      </p>
                    </td>

                    <td className="p-3 text-slate-600">
                      {student.admissionNumber || "—"}
                    </td>

                    <td className="p-3 font-bold text-slate-900">
                      {display(student.average)}
{!student.complete && student.average !== null && (
  <p className="text-[10px] font-medium text-amber-700">
    Provisional
  </p>
)}
                    </td>

                    <td className="p-3 font-semibold text-slate-700">
                      {positionLabel(student.position)}
                    </td>

                    <td className="p-3">
                      <select
                        value={edits[student.id]?.remark || "Good"}
                        onChange={(event) =>
                          updateStudent(
                            student.id,
                            "remark",
                            event.target.value
                          )
                        }
                      
                        className="w-full rounded-lg border border-slate-300 bg-white p-2 text-sm disabled:bg-slate-100 disabled:text-slate-400 print:hidden"
                      >
                        {remarkOptions.map((remark) => (
                          <option key={remark} value={remark}>
                            {remark}
                          </option>
                        ))}
                      </select>
                      <span className="hidden print:inline">
                        {edits[student.id]?.remark || "Good"}
                      </span>
                    </td>

                <td className="p-3">
  <select
    value={edits[student.id]?.decision || ""}
    onChange={(event) =>
      updateStudent(student.id, "decision", event.target.value)
    }
    className="w-full rounded-lg border border-slate-300 bg-white p-2 text-sm print:hidden"
  >
    <option value="">Select decision</option>
    {availableDecisions.map((decision) => (
      <option key={decision} value={decision}>
        {decision}
      </option>
    ))}
  </select>

  <span className="hidden print:inline">
    {edits[student.id]?.decision || "—"}
  </span>
</td>


<td className="p-3">
  <select
    value={edits[student.id]?.discipline || ""}
    onChange={(event) =>
      updateStudent(student.id, "discipline", event.target.value)
    }
    className="w-full rounded-lg border border-slate-300 bg-white p-2 text-sm print:hidden"
  >
    <option value="">Select conduct</option>
    {disciplineOptions.map((option) => (
      <option key={option} value={option}>
        {option}
      </option>
    ))}
  </select>

  <span className="hidden print:inline">
    {edits[student.id]?.discipline || "—"}
  </span>
</td>
                    <td className="p-3">
                      <span
                        className={`rounded-full px-2.5 py-1 text-xs font-bold ${
                          student.complete
                            ? "bg-green-100 text-green-800"
                            : "bg-amber-100 text-amber-800"
                        }`}
                      >
                        {student.complete ? "Complete" : "Incomplete"}
                      </span>

                      {!student.complete && (
                        <div className="mt-2 max-w-[220px] space-y-1 text-xs text-amber-800 print:hidden">
                          {student.issues.map((issue, issueIndex) => (
                            <p key={`${student.id}-${issueIndex}`}>• {issue}</p>
                          ))}
                        </div>
                      )}
                    </td>
                  </tr>
                ))}

                {displayedStudents.length === 0 && (
                  <tr>
                    <td
                      colSpan={9}
                      className="p-8 text-center text-sm text-slate-500"
                    >
                      No incomplete students found.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <div className="border-t border-slate-200 bg-slate-50 p-3 text-xs text-slate-500 print:hidden">
            Incomplete students are highlighted. Their outstanding subject
            requirements are displayed in the Result Status column.
          </div>
               </section>
      )}
        </>
      )}

          {/* General Remarks Tab */}
      {activeTab === "remarks" && (
        <>
      {/* General council remarks */}
      <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <h2 className="font-bold text-slate-900">General Council Remarks</h2>
        <p className="mt-1 text-sm text-slate-500 print:hidden">
          Record general observations, recommendations or matters arising
          during the council meeting.
        </p>

      <textarea
  value={generalRemark}
  onChange={(event) => {
    setGeneralRemark(event.target.value);
    setMessage("");
    setHasUnsavedChanges(true);
  }}
          rows={2}
          placeholder="Enter general observations, recommendations or council notes..."
         className="mt-2 w-full rounded-lg border border-slate-300 p-2 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 print:hidden"
        />

        <p className="hidden whitespace-pre-wrap print:block">
          {generalRemark || "—"}
        </p>
      </section>
        </>
      )}

          {/* Workflow Tab */}
      {activeTab === "workflow" && (
              <>
               {/* Workflow guidance */}
      <section className="rounded-xl border border-blue-200 bg-blue-50 p-4 print:hidden">
        <h2 className="font-bold text-blue-950">
          Technical Admin — Workflow Guide
        </h2>

        <div className="mt-3 grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-lg bg-white p-3">
            <p className="font-bold text-slate-800">1. Teacher</p>
            <p className="mt-1 text-slate-600">
              Enters and submits subject marks.
            </p>
          </div>
          <div className="rounded-lg bg-white p-3">
            <p className="font-bold text-slate-800">2. Class Master</p>
            <p className="mt-1 text-slate-600">
              Reviews submitted marks and returns corrections where necessary.
            </p>
          </div>
          <div className="rounded-lg bg-white p-3">
            <p className="font-bold text-slate-800">3. Technical Admin</p>
            <p className="mt-1 text-slate-600">
              Finalizes reviewed subject results, then conducts Class Council.
            </p>
          </div>
          <div className="rounded-lg bg-white p-3">
            <p className="font-bold text-slate-800">4. Next: Principal</p>
            <p className="mt-1 text-slate-600">
              Reviews and signs off council records before results publication
              and report-card issuance.
            </p>
          </div>
        </div>

        <p className="mt-3 text-xs text-blue-900">
          This page currently saves and prints council records. Principal
          approval and results publication are subsequent workflow stages.
        </p>
      </section>

      {/* Next workflow stage */}
      <section className="rounded-xl border border-slate-200 bg-white p-4 print:hidden">
        <h2 className="font-bold text-slate-900">What happens after Class Council?</h2>
        <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm text-slate-600">
          <li>Save the completed Class Council record.</li>
          <li>Print the result analysis for class council delibrations.</li>
          <li>
            Submit the council record to the Principal or School Administration
            for review and sign-off.
          </li>
          <li>
            After approval, proceed to report printing, results publication and report-card
            issuance.
          </li>
        </ol>
        <p className="mt-3 text-xs text-slate-500">
         Principal approval and results publication are handled by School Administration.
        </p>
      </section>
         </>
      )}

      {/* Print signatures */}
      <div className="hidden print:block">
        <div className="mt-10 grid grid-cols-2 gap-12 text-center text-sm">
          <div>
            <p className="font-bold">Class Master</p>
            <p className="mt-12 border-t border-black pt-2">Signature</p>
          </div>
          <div>
            <p className="font-bold">Principal</p>
            <p className="mt-12 border-t border-black pt-2">
              Signature and Stamp
            </p>
          </div>
        </div>
      </div>

      {/* Fixed Council Action Bar */}
      <div className="fixed bottom-0 left-0 right-0 z-50 border-t border-slate-200 bg-white/95 p-3 shadow-[0_-4px_15px_rgba(0,0,0,0.08)] backdrop-blur print:hidden">
        <div className="mx-auto flex max-w-[1500px] flex-wrap items-center justify-between gap-3">
          <div>
            <p
              className={`text-xs font-bold ${
                hasUnsavedChanges
                  ? "text-amber-700"
                  : message
                    ? "text-green-700"
                    : "text-slate-500"
              }`}
            >
              {saving
                ? "Saving council records..."
                : hasUnsavedChanges
                  ? "You have unsaved changes"
                  : message
                    ? "All changes saved"
                    : "Council actions"}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {currentClass?.level} {currentClass?.name} · {currentTerm?.name}
            </p>
          </div>

          <div className="flex gap-2">
            <button
              onClick={() => window.print()}
              disabled={studentResults.length === 0 || dataLoading}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50 sm:px-4"
            >
              <span className="hidden sm:inline">Print Analysis</span>
              <span className="sm:hidden">Print</span>
            </button>

            <button
              onClick={saveCouncil}
              disabled={saving || dataLoading || classStudents.length === 0}
              className="rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50 sm:px-6"
            >
              {saving ? "Saving..." : "Save Council"}
            </button>
          </div>
        </div>
      </div>

      
<style jsx global>{`
  @media print {
    @page {
      size: A4 landscape;
      margin: 5mm;
    }

    html,
    body {
      background: white !important;
      margin: 0 !important;
      padding: 0 !important;
    }

    body * {
      visibility: hidden !important;
    }

    .print-analysis,
    .print-analysis * {
      visibility: visible !important;
    }

    .print-analysis {
      display: block !important;
      position: absolute !important;
      top: 0;
      left: 0;
      width: 100%;
      margin: 0 !important;
      padding: 0 !important;
    }

    .analysis-copy {
      height: 94mm;
      box-sizing: border-box;
      overflow: hidden;
      page-break-inside: avoid;
      break-inside: avoid;
      padding: 6px !important;
    }

    .analysis-copy + .analysis-copy {
      margin-top: 5mm;
    }

    .print\\:hidden {
      display: none !important;
    }
  }
`}</style>

    </main>
  );
}
