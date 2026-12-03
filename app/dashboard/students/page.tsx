
"use client";

import { useEffect, useMemo, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import StudentBulkImport from "@/components/students/StudentBulkImport";
import {
   writeBatch,
  collection,
  doc,
  getDoc,  getDocs,  onSnapshot,
  query,
  serverTimestamp,  updateDoc,  where,
} from "firebase/firestore";
import { auth, db } from "@/lib/firebase";

type SchoolClass = {
  id: string;
  name: string;
  level: string;
  department: string;
  stream: string;
  status: string;
};

type AcademicYear = {
  id: string;
  name: string;
};

type Student = {
  id: string;
  admissionNumber: string;
  fullName: string;
  gender: string;
  dateOfBirth?: string;
  photoURL?: string;
  status: "active" | "transferred" | "withdrawn" | "graduated";
};

type Enrollment = {
  id: string;
  studentId: string;
  classId: string;
  className: string;
  status: string;
};

export default function StudentsPage() {
  const [schoolId, setSchoolId] = useState("");
  const [schoolName, setSchoolName] = useState("");
 const [loading, setLoading] = useState(true);
const [classesLoaded, setClassesLoaded] = useState(false);
const [studentsLoaded, setStudentsLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const [years, setYears] = useState<AcademicYear[]>([]);
  const [selectedYear, setSelectedYear] = useState("");

  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
const [profileStudent, setProfileStudent] = useState<Student | null>(null);
 const [selectedStudentIds, setSelectedStudentIds] = useState<string[]>([]);
const [showBulkIdPreview, setShowBulkIdPreview] = useState(false);
 
  const [showIdCard, setShowIdCard] = useState(false);
  
  const [enrollmentData, setEnrollmentData] = useState<{
  yearId: string;
  records: Enrollment[];
}>({ yearId: "", records: [] });
  const [search, setSearch] = useState("");
  const [classFilter, setClassFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");

  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState("");
  const [admissionNumber, setAdmissionNumber] = useState("");
  const [fullName, setFullName] = useState("");
  const [gender, setGender] = useState("Male");
  const [dateOfBirth, setDateOfBirth] = useState("");
  const [classId, setClassId] = useState("");

  const [showBulkImport, setShowBulkImport] = useState(false);
const [showClassPreview, setShowClassPreview] = useState(false);
const [previewClassId, setPreviewClassId] = useState("all");
const [previewOpen, setPreviewOpen] = useState(false);


  useEffect(() => {
    let stopYears: (() => void) | undefined;
    let stopClasses: (() => void) | undefined;

    const stopAuth = onAuthStateChanged(auth, async (user) => {
      if (!user) {
        window.location.replace("/login");
        return;
      }

      try {
        const profile = await getDoc(doc(db, "users", user.uid));

        if (!profile.exists()) {
          window.location.replace("/login");
          return;
        }

        const data = profile.data();

        if (
          data.active !== true ||
          data.role !== "technical_admin" ||
          !data.schoolId
        ) {
          window.location.replace("/login");
          return;
        }

        const currentSchoolId = data.schoolId as string;
        setSchoolId(currentSchoolId);
        try {
  const settingsSnapshot = await getDoc(
    doc(db, "schools", currentSchoolId, "settings", "general")
  );

  const identity = settingsSnapshot.exists()
    ? settingsSnapshot.data().identity
    : undefined;

  setSchoolName(
    typeof identity?.schoolName === "string"
      ? identity.schoolName.trim()
      : ""
  );
} catch {
  setSchoolName("");
}

        stopYears = onSnapshot(
          collection(db, "schools", currentSchoolId, "academicYears"),
          (snapshot) => {
            const records = snapshot.docs.map((item) => ({
              id: item.id,
              name: item.data().name || "",
            }));

            records.sort((a, b) => a.name.localeCompare(b.name));
            setYears(records);

            setSelectedYear((current) =>
              current && records.some((year) => year.id === current)
                ? current
                : records[0]?.id || ""
            );

            setLoading(false);
          },
          () => {
            setError("Could not load academic years.");
            setLoading(false);
          }
        );

        stopClasses = onSnapshot(
          collection(db, "schools", currentSchoolId, "classes"),
          (snapshot) => {
            const records = snapshot.docs.map((item) => ({
              id: item.id,
              name: item.data().name || "",
              level: item.data().level || "",
              department: item.data().department || "",
              stream: item.data().stream || "",
              status: item.data().status || "active",
            })) as SchoolClass[];

            records.sort((a, b) => a.name.localeCompare(b.name));
           setClasses(records);
setClassesLoaded(true);
          },
         () => {
  setError("Could not load school classes.");
  setClassesLoaded(true);
}
        );
      } catch {
        setError("Unable to verify your administrator account.");
        setLoading(false);
      }
    });

    return () => {
      stopAuth();
      stopYears?.();
      stopClasses?.();
    };
  }, []);

  useEffect(() => {
    if (!schoolId || !selectedYear) {
      
      return;
    }

    const enrollmentsRef = collection(
      db,
      "schools",
      schoolId,
      "academicYears",
      selectedYear,
      "enrollments"
    );

    const stopEnrollments = onSnapshot(
      enrollmentsRef,
      (snapshot) => {
        const records = snapshot.docs.map((item) => ({
          id: item.id,
          studentId: item.data().studentId || item.id,
          classId: item.data().classId || "",
          className: item.data().className || "",
          status: item.data().status || "active",
        })) as Enrollment[];

       setEnrollmentData({
  yearId: selectedYear,
  records,
});
      },
      () => setError("Could not load student enrolments for this year.")
    );

    return () => stopEnrollments();
  }, [schoolId, selectedYear]);

  useEffect(() => {
    if (!schoolId) return;

    const stopStudents = onSnapshot(
      collection(db, "schools", schoolId, "students"),
      (snapshot) => {
       const records = snapshot.docs.map((item) => ({
  id: item.id,
  admissionNumber: item.data().admissionNumber || "",
  fullName: item.data().fullName || "",
  gender: item.data().gender || "",
  dateOfBirth: item.data().dateOfBirth || "",
  photoURL: item.data().photoURL || "",
  status: item.data().status || "active",
})) as Student[];

        records.sort((a, b) => a.fullName.localeCompare(b.fullName));
       setStudents(records);
setStudentsLoaded(true);
      },
     () => {
  setError("Could not load the student register.");
  setStudentsLoaded(true);
}
    );

    return () => stopStudents();
  }, [schoolId]);

const studentRows = useMemo(() => {
  if (!schoolId || !selectedYear) return [];

  const enrollments =
    enrollmentData.yearId === selectedYear
      ? enrollmentData.records
      : [];

 return enrollments
  .map((enrollment) => {
    const student = students.find(
      (item) => item.id === enrollment.studentId
    );

    const schoolClass = classes.find(
      (item) => item.id === enrollment.classId
    );

    return {
      enrollment,
      student,
      className:
        schoolClass?.name ||
        enrollment.className ||
        "Class unavailable",
    };
  })
  .filter((row) => row.student)
  .sort((a, b) =>
    a.student!.fullName.localeCompare(
      b.student!.fullName,
      undefined,
      { sensitivity: "base" }
    )
  );
}, [schoolId, selectedYear, enrollmentData, students, classes]);

const classListRows = studentRows
  .filter(
    (row) =>
      row.student?.status === "active" &&
      (previewClassId === "all" ||
        row.enrollment.classId === previewClassId)
  )
  .sort((a, b) =>
    a.student!.fullName.localeCompare(
      b.student!.fullName,
      undefined,
      { sensitivity: "base" }
    )

  );
const selectedStudentRows = studentRows.filter(
  (row) =>
    row.student &&
    selectedStudentIds.includes(row.student.id)
);

const selectedIdCardPages = Array.from(
  { length: Math.ceil(selectedStudentRows.length / 8) },
  (_, index) => selectedStudentRows.slice(index * 8, index * 8 + 8)
);
  const filteredStudents = studentRows.filter((row) => {
    const student = row.student!;

    const matchesSearch = [
      student.fullName,
      student.admissionNumber,
      row.className,
    ].join(" ").toLowerCase().includes(search.toLowerCase());



    const matchesClass =
      classFilter === "all" || row.enrollment.classId === classFilter;

    const matchesStatus =
      statusFilter === "all" || student.status === statusFilter;

    return matchesSearch && matchesClass && matchesStatus;
  });

  const activeCount = studentRows.filter(
    (row) => row.student?.status === "active"
  ).length;

  function resetForm() {
    setEditingId("");
    setAdmissionNumber("");
    setFullName("");
    setGender("Male");
    setClassId("");
    setShowForm(false);
  }

  function openNewStudentForm() {
    setError("");
    setMessage("");
    setEditingId("");
    setAdmissionNumber("");
    setFullName("");
    setGender("Male");
    setClassId(classes.find((item) => item.status === "active")?.id || "");
    setShowForm(true);
  }

  function openEditForm(student: Student, currentClassId: string) {
    setEditingId(student.id);
    setAdmissionNumber(student.admissionNumber);
    setFullName(student.fullName);
    setGender(student.gender);
    setDateOfBirth(student.dateOfBirth || "");
    setClassId(currentClassId);
    setShowForm(true);
    setError("");
    setMessage("");
  }

  async function saveStudent(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    setMessage("");

    if (!schoolId || !selectedYear) {
      setError("Create or select an academic year before registering students.");
      return;
    }

    if (!admissionNumber.trim() || !fullName.trim() || !classId) {
      setError("Please complete all required student details.");
      return;
    }

    const selectedClass = classes.find(
      (item) => item.id === classId && item.status === "active"
    );

    if (!selectedClass) {
      setError("Please select an available active class.");
      return;
    }

    setSaving(true);

    try {
      const normalizedAdmission = admissionNumber.trim().toUpperCase();

      const duplicateQuery = query(
        collection(db, "schools", schoolId, "students"),
        where("admissionNumber", "==", normalizedAdmission)
      );

      const duplicateResults = await getDocs(duplicateQuery);

      const duplicate = duplicateResults.docs.some(
        (item) => item.id !== editingId
      );

      if (duplicate) {
        setError("This admission number is already registered.");
        setSaving(false);
        return;
      }

      const studentData = {
        admissionNumber: normalizedAdmission,
        fullName: fullName.trim(),
        gender,
        dateOfBirth: dateOfBirth || "",
        updatedAt: serverTimestamp(),
      };

 if (editingId) {
  const enrollmentsRef = collection(
    db,
    "schools",
    schoolId,
    "academicYears",
    selectedYear,
    "enrollments"
  );

  const matchingEnrollments = await getDocs(
    query(enrollmentsRef, where("studentId", "==", editingId))
  );

  let enrollmentRef;

  if (!matchingEnrollments.empty) {
    enrollmentRef = matchingEnrollments.docs[0].ref;
  } else {
    const fallbackRef = doc(enrollmentsRef, editingId);
    const fallbackSnapshot = await getDoc(fallbackRef);

    if (!fallbackSnapshot.exists()) {
      throw new Error("Student enrollment record was not found.");
    }

    enrollmentRef = fallbackRef;
  }

  const batch = writeBatch(db);

  batch.update(
    doc(db, "schools", schoolId, "students", editingId),
    studentData
  );

  batch.update(enrollmentRef, {
    classId: selectedClass.id,
    className: selectedClass.name,
    updatedAt: serverTimestamp(),
  });

  await batch.commit();

  setMessage("Student details updated successfully.");
} else {
  const studentRef = doc(
    collection(db, "schools", schoolId, "students")
  );

  const enrollmentRef = doc(
    db,
    "schools",
    schoolId,
    "academicYears",
    selectedYear,
    "enrollments",
    studentRef.id
  );

  const batch = writeBatch(db);

  batch.set(studentRef, {
    ...studentData,
    status: "active",
    createdAt: serverTimestamp(),
  });

  batch.set(enrollmentRef, {
    studentId: studentRef.id,
    classId: selectedClass.id,
    className: selectedClass.name,
    status: "active",
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  await batch.commit();

  setMessage("Student registered successfully.");
}
      resetForm();
      setDateOfBirth("");
    } catch {
      setError("Could not save the student. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  async function changeStudentStatus(
    student: Student,
    status: Student["status"]
  ) {
    if (!schoolId) return;

    const actionText =
      status === "active"
        ? "restore this student to active status"
        : `mark this student as ${status}`;

    if (!window.confirm(`Are you sure you want to ${actionText}?`)) return;

    setError("");
    setMessage("");

    try {
      await updateDoc(
        doc(db, "schools", schoolId, "students", student.id),
        {
          status,
          updatedAt: serverTimestamp(),
        }
      );

      setMessage(`${student.fullName}'s status has been updated.`);
    } catch {
      setError("Could not update the student's status.");
    }
  }

  const activeClasses = classes.filter(
    (item) => item.status === "active"
  );


async function handleStudentPhotoUpload(file: File) {
  if (!profileStudent || !schoolId) return;

  if (!file.type.startsWith("image/")) {
    alert("Please select an image.");
    return;
  }

  if (file.size > 5 * 1024 * 1024) {
    alert("Image must be smaller than 5 MB.");
    return;
  }

  const formData = new FormData();
  formData.append("file", file);
  formData.append("upload_preset", "godspeed_public_images");
  formData.append("folder", "gs-scholar/students");

  try {
    const response = await fetch(
      "https://api.cloudinary.com/v1_1/devp5mty0/image/upload",
      { method: "POST", body: formData }
    );

    const result = await response.json();

    if (!response.ok) {
      throw new Error(result.error?.message || "Photo upload failed.");
    }

    await updateDoc(
      doc(db, "schools", schoolId, "students", profileStudent.id),
      { photoURL: result.secure_url }
    );

    setProfileStudent((previous) =>
      previous ? { ...previous, photoURL: result.secure_url } : null
    );

    alert("Student photograph uploaded successfully.");
  } catch (error) {
    alert(error instanceof Error ? error.message : "Photo upload failed.");
  }
}


  return (
    <main className="mx-auto w-full max-w-7xl space-y-7 px-4 py-6 sm:px-6 lg:px-8">
      <header>
        <p className="text-sm font-bold uppercase tracking-wide text-blue-700">
          School administration
        </p>
        <h1 className="mt-2 text-3xl font-bold text-slate-950">
          Student Register
        </h1>
        <p className="mt-2 max-w-2xl text-base leading-7 text-slate-600">
          Register students, assign them to classes and manage their school records.
        </p>
      </header>

      {message && (
        <div role="status" className="rounded-xl border border-blue-200 bg-blue-50 p-4 text-base text-blue-900">
          {message}
        </div>
      )}

      {error && (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-base text-red-800">
          {error}
        </div>
      )}

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 sm:items-end">
          <div>
            <label className="mb-2 block text-base font-semibold text-slate-800">
              Academic year
            </label>
            <select
              value={selectedYear}
              onChange={(e) => {
                setSelectedYear(e.target.value);
                setMessage("");
                setError("");
              }}
              className="min-h-14 w-full rounded-xl border-2 border-slate-300 bg-white px-4 text-lg"
            >
              <option value="">Select academic year</option>
              {years.map((year) => (
                <option key={year.id} value={year.id}>
                  {year.name}
                </option>
              ))}
            </select>
          </div>

          <button
            onClick={openNewStudentForm}
            disabled={!selectedYear || activeClasses.length === 0}
            className="min-h-14 rounded-xl bg-blue-800 px-6 py-3 text-base font-bold text-white hover:bg-blue-900 disabled:cursor-not-allowed disabled:opacity-50"
          >
            + Register new student
          </button>
       <button
  type="button"
  onClick={() => {
    setShowBulkImport(true);
    setShowClassPreview(false);
  }}
  disabled={!selectedYear}
  className="min-h-14 rounded-xl border-2 border-blue-800 px-5 py-3 font-bold text-blue-800 hover:bg-blue-50 disabled:opacity-50"
>
  Bulk import students
</button>

<button
  type="button"
  onClick={() => {
    setShowClassPreview(true);
    setShowBulkImport(false);
    setPreviewOpen(true);
  }}
  disabled={!selectedYear}
  className="min-h-14 rounded-xl border-2 border-slate-400 px-5 py-3 font-bold text-slate-800 hover:bg-slate-50 disabled:opacity-50"
>
  Print class list
</button>
        </div>
      </section>

     {loading ||
!classesLoaded ||
!studentsLoaded ||
(!!selectedYear && enrollmentData.yearId !== selectedYear) ? (
        <div className="rounded-xl border bg-white p-8 text-center text-lg text-slate-600">
          Loading student register...
        </div>
      ) : years.length === 0 ? (
        <section className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center">
          <h2 className="text-xl font-bold text-slate-900">
            Academic year required
          </h2>
          <p className="mt-3 text-base leading-7 text-slate-600">
            Please create an academic year in Academic Calendar before registering students.
          </p>
        </section>
      ) : activeClasses.length === 0 ? (
        <section className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center">
          <h2 className="text-xl font-bold text-slate-900">
            No active classes available
          </h2>
          <p className="mt-3 text-base leading-7 text-slate-600">
            Create or restore classes in the Classes section before registering students.
          </p>
        </section>
      ) : (
        <>
          <section className="grid gap-4 sm:grid-cols-3">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <p className="text-base text-slate-600">
                Students enrolled this year
              </p>
              <p className="mt-2 text-3xl font-bold text-slate-950">
                {studentRows.length}
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <p className="text-base text-slate-600">
                Active students
              </p>
              <p className="mt-2 text-3xl font-bold text-blue-800">
                {activeCount}
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <p className="text-base text-slate-600">
                Classes available
              </p>
              <p className="mt-2 text-3xl font-bold text-slate-950">
                {activeClasses.length}
              </p>
            </div>
          </section>

          {showForm && (
            <section className="rounded-2xl border-2 border-blue-200 bg-white p-5 shadow-sm sm:p-7">
              <h2 className="text-2xl font-bold text-slate-950">
                {editingId ? "Update student record" : "New student registration"}
              </h2>
              <p className="mt-2 text-base leading-7 text-slate-600">
                Enter the student&apos;s details and select the class for this academic year.
              </p>

              <form onSubmit={saveStudent} className="mt-6 space-y-5">
                <div className="grid gap-5 sm:grid-cols-2">
                  <div>
                    <label className="mb-2 block text-base font-semibold text-slate-800">
                      Admission number
                    </label>
                    <input
                      value={admissionNumber}
                      onChange={(e) => setAdmissionNumber(e.target.value)}
                      required
                      placeholder="Example: GTHS/2026/001"
                      className="min-h-14 w-full rounded-xl border-2 border-slate-300 px-4 text-base"
                    />
                  </div>

                  <div>
                    <label className="mb-2 block text-base font-semibold text-slate-800">
                      Student&apos;s full name
                    </label>
                    <input
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      required
                      placeholder="Enter full name"
                      className="min-h-14 w-full rounded-xl border-2 border-slate-300 px-4 text-base"
                    />
                  </div>

                  <div>
                    <label className="mb-2 block text-base font-semibold text-slate-800">
                      Gender
                    </label>
                    <select
                      value={gender}
                      onChange={(e) => setGender(e.target.value)}
                      className="min-h-14 w-full rounded-xl border-2 border-slate-300 bg-white px-4 text-base"
                    >
                      <option>Male</option>
                      <option>Female</option>
                    </select>
                  </div>

<div>
  <label className="mb-2 block text-base font-semibold text-slate-800">
    Date of Birth (optional)
  </label>
  <input
    type="date"
    value={dateOfBirth}
    onChange={(e) => setDateOfBirth(e.target.value)}
    className="min-h-14 w-full rounded-xl border-2 border-slate-300 px-4 text-base"
  />
</div>
                  <div>
                    <label className="mb-2 block text-base font-semibold text-slate-800">
                      Class for {years.find((year) => year.id === selectedYear)?.name}
                    </label>
                    <select
                      value={classId}
                      onChange={(e) => setClassId(e.target.value)}
                      required
                      className="min-h-14 w-full rounded-xl border-2 border-slate-300 bg-white px-4 text-base"
                    >
                      <option value="">Select class</option>
                      {activeClasses.map((schoolClass) => (
                        <option key={schoolClass.id} value={schoolClass.id}>
                          {schoolClass.name}
                          {schoolClass.department
                            ? ` — ${schoolClass.department}`
                            : ""}
                          {schoolClass.stream
                            ? ` — ${schoolClass.stream}`
                            : ""}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="flex flex-wrap gap-3 pt-2">
                  <button
                    type="submit"
                    disabled={saving}
                    className="min-h-14 rounded-xl bg-blue-800 px-7 py-3 text-base font-bold text-white hover:bg-blue-900 disabled:opacity-60"
                  >
                    {saving
                      ? "Saving..."
                      : editingId
                      ? "Save changes"
                      : "Register student"}
                  </button>

                  <button
                    type="button"
                    onClick={resetForm}
                    className="min-h-14 rounded-xl border-2 border-slate-300 px-7 py-3 text-base font-semibold text-slate-800 hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            </section>
          )}

          <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="border-b border-slate-200 p-5 sm:p-6">
              <h2 className="text-xl font-bold text-slate-950">
                Student register
              </h2>
              <p className="mt-2 text-base text-slate-600">
                Search and manage students enrolled in the selected academic year.
              </p>

              <div className="mt-5 grid gap-4 sm:grid-cols-3">
                <div className="sm:col-span-1">
                  <label className="mb-2 block text-sm font-semibold text-slate-700">
                    Search students
                  </label>
                  <input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Name or admission number"
                    className="min-h-13 w-full rounded-xl border-2 border-slate-300 px-4 py-3 text-base"
                  />
                </div>

                <div>
                  <label className="mb-2 block text-sm font-semibold text-slate-700">
                    Filter by class
                  </label>
                  <select
                    value={classFilter}
                    onChange={(e) => setClassFilter(e.target.value)}
                    className="min-h-13 w-full rounded-xl border-2 border-slate-300 bg-white px-4 py-3 text-base"
                  >
                    <option value="all">All classes</option>
                    {activeClasses.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-2 block text-sm font-semibold text-slate-700">
                    Filter by status
                  </label>
                  <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    className="min-h-13 w-full rounded-xl border-2 border-slate-300 bg-white px-4 py-3 text-base"
                  >
                    <option value="all">All statuses</option>
                    <option value="active">Active</option>
                    <option value="transferred">Transferred</option>
                    <option value="withdrawn">Withdrawn</option>
                    <option value="graduated">Graduated</option>
                  </select>
                </div>
              </div>
              <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-50 p-4">
  <label className="flex items-center gap-2 font-semibold text-slate-700">
    <input
      type="checkbox"
      checked={
        filteredStudents.length > 0 &&
        filteredStudents.every((row) =>
          selectedStudentIds.includes(row.student!.id)
        )
      }
      onChange={(e) => {
        if (e.target.checked) {
          setSelectedStudentIds((current) =>
            Array.from(new Set([
              ...current,
              ...filteredStudents.map((row) => row.student!.id),
            ]))
          );
        } else {
          const visibleIds = filteredStudents.map(
            (row) => row.student!.id
          );
          setSelectedStudentIds((current) =>
            current.filter((id) => !visibleIds.includes(id))
          );
        }
      }}
    />
    Select all filtered students
  </label>

  <span className="text-sm text-slate-600">
    {selectedStudentIds.length} selected
  </span>

  <button
    type="button"
    disabled={selectedStudentIds.length === 0}
    onClick={() => setShowBulkIdPreview(true)}
    className="rounded-lg bg-blue-800 px-5 py-3 font-bold text-white disabled:opacity-40"
  >
    Preview Selected IDs
  </button>
</div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[850px] text-left text-base">
                <thead className="bg-slate-50 text-sm text-slate-600">
                  <tr>
                  <th className="px-5 py-4">Select</th>
                    <th className="px-5 py-4">Admission number</th>
                    <th className="px-5 py-4">Student name</th>
                    <th className="px-5 py-4">Gender</th>
                    <th className="px-5 py-4">Class</th>
                    <th className="px-5 py-4">Status</th>
                    <th className="px-5 py-4">Action</th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-slate-200">
                  {filteredStudents.map((row) => {
                    const student = row.student!;

                    return (
                      <tr key={student.id} className="hover:bg-slate-50">
                     <td className="px-5 py-5">
  <input
    type="checkbox"
    checked={selectedStudentIds.includes(student.id)}
    onChange={(e) => {
      setSelectedStudentIds((current) =>
        e.target.checked
          ? [...current, student.id]
          : current.filter((id) => id !== student.id)
      );
    }}
    className="h-5 w-5"
  />
</td>

<td className="px-5 py-5 font-semibold text-slate-700">
  {student.admissionNumber}
</td>
                        <td className="px-5 py-5 font-bold text-slate-950">
                          {student.fullName}
                        </td>
                        <td className="px-5 py-5 text-slate-700">
                          {student.gender}
                        </td>
                        <td className="px-5 py-5 text-slate-700">
                          {row.className}
                        </td>
                        <td className="px-5 py-5">
                          <span className={`inline-block rounded-full px-3 py-2 text-sm font-bold ${
                            student.status === "active"
                              ? "bg-blue-100 text-blue-800"
                              : "bg-slate-100 text-slate-700"
                          }`}>
                            {student.status.charAt(0).toUpperCase() +
                              student.status.slice(1)}
                          </span>
                        </td>
                        <td className="px-5 py-5">
                          <div className="flex flex-wrap gap-2">
                          <button
  type="button"
 onClick={() => {
  setProfileStudent(student);
  setShowIdCard(false);
}}
  className="rounded-lg bg-blue-800 px-3 py-2 text-sm font-semibold text-white hover:bg-blue-900"
>
  View Profile
</button>
                            <button
                              onClick={() =>
                                openEditForm(student, row.enrollment.classId)
                              }
                              className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold hover:bg-slate-100"
                            >
                              Edit
                            </button>

                            {student.status === "active" ? (
                              <button
                                onClick={() =>
                                  changeStudentStatus(student, "transferred")
                                }
                                className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100"
                              >
                                Mark transferred
                              </button>
                            ) : (
                              <button
                                onClick={() =>
                                  changeStudentStatus(student, "active")
                                }
                                className="rounded-lg border border-blue-200 px-3 py-2 text-sm font-semibold text-blue-800 hover:bg-blue-50"
                              >
                                Restore
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}

                  {filteredStudents.length === 0 && (
                    <tr>
                      <td
                        colSpan={7}
                        className="px-5 py-12 text-center text-base text-slate-600"
                      >
                        No students found for these search options.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            <div className="border-t border-slate-200 bg-slate-50 px-5 py-4 text-sm text-slate-600">
              Showing {filteredStudents.length} of {studentRows.length} enrolled students.
            </div>
          </section>
        </>
      )}

     {showBulkImport && selectedYear && (
  <div className="fixed inset-0 z-50 overflow-y-auto bg-gray-200 p-2 md:p-6">

    <div className="sticky top-0 z-20 mb-5 flex items-center justify-between gap-3 rounded-lg bg-white p-4 shadow">
      <h2 className="text-lg font-bold text-slate-950">
        Bulk Import Students
      </h2>

      <button
        type="button"
        onClick={() => setShowBulkImport(false)}
        className="rounded-lg border px-5 py-3 font-semibold hover:bg-gray-50"
      >
        Close
      </button>
    </div>

    <div className="mx-auto max-w-6xl rounded-2xl bg-white p-4 shadow-sm md:p-6">
      <StudentBulkImport
        schoolId={schoolId}
        selectedYear={selectedYear}
        classes={activeClasses}
        existingStudents={students}
        onImported={() => {
          setShowBulkImport(false);
          setMessage("Students imported successfully.");
        }}
      />
    </div>

  </div>
)}
       

    {showClassPreview && selectedYear && (
  <section
    className={
      previewOpen
        ? "fixed inset-0 z-50 overflow-y-auto bg-gray-200 p-2 md:p-6"
        : "rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7"
    }
  >
         <div className="no-print sticky top-0 z-20 mb-5 flex flex-wrap items-center justify-between gap-3 rounded-lg bg-white p-4 shadow">
  <h2 className="text-lg font-bold text-slate-950">
    Class List Preview
  </h2>

  <div className="flex flex-wrap gap-2">
    <button
      type="button"
      onClick={() => window.print()}
      className="rounded-lg bg-blue-800 px-5 py-3 font-bold text-white hover:bg-blue-900"
    >
      Print / Save as PDF
    </button>

    <button
      type="button"
      onClick={() => {
        setPreviewOpen(false);
        setShowClassPreview(false);
      }}
      className="rounded-lg border px-5 py-3 font-semibold hover:bg-gray-50"
    >
      Close
    </button>
  </div>
</div>

<div className="no-print mb-4 flex flex-wrap items-center gap-3">

       

            <div className="flex flex-wrap gap-3">
              <select
                value={previewClassId}
                onChange={(e) => setPreviewClassId(e.target.value)}
                className="min-h-12 rounded-xl border-2 border-slate-300 bg-white px-3"
              >
                <option value="all">All classes</option>
                {activeClasses.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>
            
            </div>
          </div>

          <div className="print-area mt-7">
     <div className="mb-4 text-center leading-tight">
  {schoolName && (
    <h2 className="text-lg font-bold uppercase">
      {schoolName}
    </h2>
  )}

  <h3 className="mt-1 text-base font-bold uppercase">
    Student Class List
  </h3>

  <p className="mt-2 text-sm font-semibold">
    Academic Year:{" "}
    {years.find((year) => year.id === selectedYear)?.name}
  </p>

  <p className="mt-1 text-sm">
    Class:{" "}
    {previewClassId === "all"
      ? "All classes"
      : activeClasses.find(
          (item) => item.id === previewClassId
        )?.name}
    {" | "}
    Total active students: {classListRows.length}
  </p>
</div>

            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr>
                  <th className="border border-slate-400 p-2">No.</th>
                  <th className="border border-slate-400 p-2">
                    Admission number
                  </th>
                  <th className="border border-slate-400 p-2">
                    Student full name
                  </th>
                  <th className="border border-slate-400 p-2">Gender</th>
                  {previewClassId === "all" && (
                    <th className="border border-slate-400 p-2">Class</th>
                  )}
                  <th className="border border-slate-400 p-2">
                    Signature
                  </th>
                </tr>
              </thead>
              <tbody>
                {classListRows.map((row, index) => (
                  <tr key={row.student!.id}>
                    <td className="border border-slate-400 p-2">
                      {index + 1}
                    </td>
                    <td className="border border-slate-400 p-2">
                      {row.student!.admissionNumber}
                    </td>
                    <td className="border border-slate-400 p-2 font-medium">
                      {row.student!.fullName}
                    </td>
                    <td className="border border-slate-400 p-2">
                      {row.student!.gender}
                    </td>
                    {previewClassId === "all" && (
                      <td className="border border-slate-400 p-2">
                        {row.className}
                      </td>
                    )}
                    <td className="border border-slate-400 p-2"></td>
                  </tr>
                ))}

                {classListRows.length === 0 && (
                  <tr>
                    <td
                      colSpan={previewClassId === "all" ? 6 : 5}
                      className="border border-slate-400 p-5 text-center"
                    >
                      No active students found.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>

            <div className="mt-12 flex justify-between gap-8 text-sm">
              <p>Class Teacher: ____________________</p>
              <p>Date: ____________________</p>
            </div>
          </div>

                </section>
      )}

      {/* Global print styles: class list and student ID */}
      <style jsx global>{`
        @media print {
          body * {
            visibility: hidden !important;
          }

          /* Print the class list by default */
          .print-area,
          .print-area * {
            visibility: visible !important;
          }

          .print-area {
            position: absolute !important;
            left: 0 !important;
            top: 0 !important;
            width: 100% !important;
            padding: 15px !important;
          }

          /* When an ID card exists, print only the ID card */
    /* Individual student ID */
body:has(#student-id-card) .print-area,
body:has(#student-id-card) .print-area *,
body:has(#student-id-card) .bulk-id-print-area,
body:has(#student-id-card) .bulk-id-print-area * {
  visibility: hidden !important;
}

#student-id-card,
#student-id-card * {
  visibility: visible !important;
}
#student-id-card {
  position: fixed !important;
  left: 0 !important;
  top: 0 !important;
  width: 85.6mm !important;
  height: 54mm !important;
  margin: 0 !important;
  box-shadow: none !important;
  border-radius: 0 !important;
  -webkit-print-color-adjust: exact !important;
  print-color-adjust: exact !important;
}

/* Bulk student IDs */
body:has(.bulk-id-print-area):not(:has(#student-id-card)) .print-area,
body:has(.bulk-id-print-area):not(:has(#student-id-card)) .print-area * {
  visibility: hidden !important;
}

.bulk-id-print-area,
.bulk-id-print-area * {
  visibility: visible !important;
}

.bulk-id-print-area {
  position: absolute !important;
  left: 0 !important;
  top: 0 !important;
  width: 100% !important;
}

.bulk-id-page {
  page-break-after: always;
  break-after: page;
}

.bulk-id-page:last-child {
  page-break-after: auto;
  break-after: auto;
}
          .no-print {
            display: none !important;
          }

          table {
            page-break-inside: auto;
          }

          tr {
            page-break-inside: avoid;
          }
        }

        @page {
          size: A4 portrait;
          margin: 12mm;
        }
      `}</style>


{showBulkIdPreview && (
  <div className="fixed inset-0 z-[60] overflow-y-auto bg-slate-200 p-3 sm:p-6">
    <div className="no-print sticky top-0 z-20 mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-white p-4 shadow">
      <div>
        <h2 className="font-bold text-slate-900">Student ID Cards Preview</h2>
        <p className="text-sm text-slate-600">
          {selectedStudentRows.length} students selected · 8 cards per A4 page
        </p>
      </div>

      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => window.print()}
          className="rounded-lg bg-blue-800 px-5 py-3 font-bold text-white"
        >
          Print Selected IDs
        </button>

        <button
          type="button"
          onClick={() => setShowBulkIdPreview(false)}
          className="rounded-lg border px-5 py-3 font-semibold"
        >
          Close
        </button>
      </div>
    </div>

    <div className="bulk-id-print-area mx-auto max-w-[210mm] bg-white p-[12mm]">
      {selectedIdCardPages.map((page, pageIndex) => (
        <div
          key={pageIndex}
          className="bulk-id-page grid grid-cols-2 justify-items-center gap-x-[30mm] gap-y-[10mm]"
        >
          {page.map((row) => {
            const student = row.student!;

            return (
              <div
                key={student.id}
                className="flex h-[54mm] w-[85.6mm] overflow-hidden border-2 border-blue-900 bg-white"
              >
                <div className="flex w-[32%] items-center justify-center bg-blue-900 p-2">
                  {student.photoURL ? (
                    <img
                      src={student.photoURL}
                      alt={student.fullName}
                      className="h-24 w-full rounded-md object-cover"
                    />
                  ) : (
                    <div className="flex h-20 w-20 items-center justify-center rounded-full bg-white text-3xl font-bold text-blue-900">
                      {student.fullName.charAt(0).toUpperCase()}
                    </div>
                  )}
                </div>

                <div className="flex flex-1 flex-col justify-center p-3 text-slate-900">
                  <p className="text-[9px] font-bold uppercase text-blue-900">
                    {schoolName || "School"}
                  </p>

                  <p className="mt-2 text-sm font-extrabold leading-tight">
                    {student.fullName}
                  </p>

                  <p className="mt-2 text-[10px]">
                    Admission: {student.admissionNumber}
                  </p>

                  <p className="text-[10px]">
                    DOB: {student.dateOfBirth || "Not provided"}
                  </p>

                  <p className="text-[10px]">
                    Class: {row.className}
                  </p>

                  <p className="mt-auto text-[8px] font-bold text-blue-900">
                    STUDENT ID CARD
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      ))}
    </div>
  </div>
)}
      {profileStudent && (
  <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
    <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-bold text-slate-900">
          Student Profile
        </h2>

        <button
          type="button"
         onClick={() => {
  setProfileStudent(null);
  setShowIdCard(false);
}}
          className="rounded-lg border px-3 py-2 text-sm font-semibold"
        >
          Close
        </button>
      </div>

      <div className="mt-6 flex items-center gap-4">
     
{profileStudent.photoURL ? (
  <img
    src={profileStudent.photoURL}
    alt={profileStudent.fullName}
    className="h-24 w-24 rounded-xl object-cover"
  />
) : (
  <div className="flex h-24 w-24 items-center justify-center rounded-xl bg-slate-100 text-3xl font-bold text-slate-500">
    {profileStudent.fullName.charAt(0).toUpperCase()}
  </div>
)}

<div>
 

  <h3 className="mt-3 text-lg font-bold text-slate-900">
    {profileStudent.fullName}
  </h3>
  <p className="text-sm text-slate-500">
    {profileStudent.admissionNumber}
  </p>
</div>

      </div>

      <div className="mt-6 grid grid-cols-2 gap-4">
  <div>
    <p className="text-xs text-slate-500">Class</p>
    <p className="font-semibold">
      {studentRows.find(
        (row) => row.student?.id === profileStudent.id
      )?.className || "Not available"}
    </p>
  </div>
        <div>
          <p className="text-xs text-slate-500">Gender</p>
          <p className="font-semibold">{profileStudent.gender || "Not provided"}</p>
        </div>

        <div>
          <p className="text-xs text-slate-500">Date of Birth</p>
          <p className="font-semibold">
            {profileStudent.dateOfBirth || "Not provided"}
          </p>
        </div>

        <div>
          <p className="text-xs text-slate-500">Admission Number</p>
          <p className="font-semibold">{profileStudent.admissionNumber}</p>
        </div>

        <div>
          <p className="text-xs text-slate-500">Status</p>
          <p className="font-semibold capitalize">{profileStudent.status}</p>
        </div>
      </div>


<div className="mt-6 flex justify-end gap-2">
  <label className="cursor-pointer rounded-lg bg-blue-800 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-900">
    Take Photo
    <input
      type="file"
      accept="image/*"
      capture="user"
      className="hidden"
      onChange={(e) => {
        const file = e.target.files?.[0];
        if (file) void handleStudentPhotoUpload(file);
        e.currentTarget.value = "";
      }}
    />
  </label>

  <label className="cursor-pointer rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50">
    Upload Photo
    <input
      type="file"
      accept="image/*"
      className="hidden"
      onChange={(e) => {
        const file = e.target.files?.[0];
        if (file) void handleStudentPhotoUpload(file);
        e.currentTarget.value = "";
      }}
    />
  </label>
</div>

<div className="mt-3 flex justify-end">
  <button
    type="button"
    onClick={() => setShowIdCard(!showIdCard)}
    className="rounded-lg border border-blue-800 px-4 py-2 text-sm font-semibold text-blue-800 hover:bg-blue-50"
  >
    {showIdCard ? "Hide ID Preview" : "Preview Student ID"}
  </button>
</div>


{showIdCard && (
  <div className="mt-5 flex justify-center">
    <div
      id="student-id-card"
      className="flex h-[54mm] w-[85.6mm] overflow-hidden rounded-xl border-2 border-blue-900 bg-white shadow-md"
    >
      <div className="flex w-[32%] items-center justify-center bg-blue-900 p-2">
        {profileStudent.photoURL ? (
          <img
            src={profileStudent.photoURL}
            alt="Student"
            className="h-24 w-full rounded-md object-cover"
          />
        ) : (
          <div className="flex h-20 w-20 items-center justify-center rounded-full bg-white text-3xl font-bold text-blue-900">
            {profileStudent.fullName.charAt(0).toUpperCase()}
          </div>
        )}
      </div>

      <div className="flex flex-1 flex-col justify-center p-3 text-slate-900">
        <p className="text-[9px] font-bold uppercase text-blue-900">
          {schoolName || "School"}
        </p>

        <p className="mt-2 text-sm font-extrabold leading-tight">
          {profileStudent.fullName}
        </p>

        <p className="mt-2 text-[10px]">
          Admission: {profileStudent.admissionNumber}
        </p>

        <p className="text-[10px]">
          DOB: {profileStudent.dateOfBirth || "Not provided"}
        </p>

        <p className="text-[10px]">
          Class: {
            studentRows.find(
              (row) => row.student?.id === profileStudent.id
            )?.className || "Not available"
          }
        </p>

        <p className="mt-auto text-[8px] font-bold text-blue-900">
          STUDENT ID CARD
        </p>
      </div>
    </div>
  </div>
)}

{showIdCard && (
  <div className="mt-3 flex justify-end">
    <button
      type="button"
      onClick={() => window.print()}
      className="rounded-lg bg-blue-800 px-5 py-2 font-semibold text-white hover:bg-blue-900"
    >
      Print Student ID
    </button>
  </div>
)}
      <button
        type="button"
        onClick={() => {
          const student = profileStudent;
          const row = filteredStudents.find(
            (item) => item.student?.id === student.id
          );

          setProfileStudent(null);

          if (row) {
            openEditForm(student, row.enrollment.classId);
          }
        }}
        className="mt-6 w-full rounded-xl bg-blue-800 px-5 py-3 font-bold text-white hover:bg-blue-900"
      >
        Edit Profile
      </button>
    </div>
  </div>
)}

    </main>
  );
}
