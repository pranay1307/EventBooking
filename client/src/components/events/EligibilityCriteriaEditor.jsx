import React from 'react';

export const deriveEligibilitySummaryText = (criteria) => {
  if (!criteria) return '';
  const parts = [];
  if (Array.isArray(criteria.allowedCourses) && criteria.allowedCourses.length > 0) {
    parts.push(`Programs: ${criteria.allowedCourses.join(', ')}`);
  }
  if (Array.isArray(criteria.allowedDepartments) && criteria.allowedDepartments.length > 0) {
    parts.push(`Departments: ${criteria.allowedDepartments.join(', ')}`);
  }
  if (Array.isArray(criteria.allowedYears) && criteria.allowedYears.length > 0) {
    parts.push(`Years: ${criteria.allowedYears.map((y) => `Year ${y}`).join(', ')}`);
  }
  return parts.join(' · ');
};

export const EligibilityCriteriaEditor = ({
  eligibility = '',
  eligibilityCriteria = { allowedCourses: [], allowedDepartments: [], allowedYears: [] },
  onEligibilityChange,
  onCriteriaChange,
  campusConfig = {},
  disabled = false
}) => {
  const courses = campusConfig.courses || [];
  const departments = (campusConfig.departments || []).filter((d) => d !== 'Administration');
  const years = campusConfig.academicYears || [1, 2, 3, 4];

  const currentCriteria = {
    allowedCourses: Array.isArray(eligibilityCriteria?.allowedCourses) ? eligibilityCriteria.allowedCourses : [],
    allowedDepartments: Array.isArray(eligibilityCriteria?.allowedDepartments) ? eligibilityCriteria.allowedDepartments : [],
    allowedYears: Array.isArray(eligibilityCriteria?.allowedYears) ? eligibilityCriteria.allowedYears : []
  };

  const toggleItem = (key, val) => {
    if (disabled) return;
    const list = currentCriteria[key] || [];
    const nextList = list.includes(val) ? list.filter((item) => item !== val) : [...list, val];
    onCriteriaChange({
      ...currentCriteria,
      [key]: nextList
    });
  };

  const hasRestrictions =
    currentCriteria.allowedCourses.length > 0 ||
    currentCriteria.allowedDepartments.length > 0 ||
    currentCriteria.allowedYears.length > 0;

  const derivedPlaceholder = deriveEligibilitySummaryText(currentCriteria) || 'Open to all enrolled students';

  return (
    <div className="space-y-3">
      <div>
        <label className="block text-slate-700 font-semibold mb-1 text-xs">
          Eligibility Summary (Public Display)
        </label>
        <input
          type="text"
          name="eligibility"
          disabled={disabled}
          value={eligibility}
          onChange={(e) => onEligibilityChange(e.target.value)}
          placeholder={derivedPlaceholder}
          className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 disabled:bg-slate-100"
        />
      </div>

      <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-semibold text-slate-800 text-xs">
            Structured Academic Eligibility Restrictions (Optional)
          </span>
          {hasRestrictions && !disabled ? (
            <button
              type="button"
              onClick={() =>
                onCriteriaChange({ allowedCourses: [], allowedDepartments: [], allowedYears: [] })
              }
              className="text-[11px] font-semibold text-academic-blue hover:underline"
            >
              Clear Restrictions
            </button>
          ) : (
            <span className="text-[11px] text-slate-500">Leave unselected to allow all students</span>
          )}
        </div>

        <div className="space-y-2.5">
          {courses.length > 0 && (
            <div>
              <span className="text-[11px] font-semibold text-slate-600 block mb-1">Allowed Programs / Courses</span>
              <div className="flex flex-wrap gap-1.5">
                {courses.map((course) => {
                  const active = currentCriteria.allowedCourses.includes(course);
                  return (
                    <button
                      key={course}
                      type="button"
                      disabled={disabled}
                      onClick={() => toggleItem('allowedCourses', course)}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-semibold border transition-colors disabled:opacity-60 ${
                        active
                          ? 'bg-academic-navy text-white border-academic-navy'
                          : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-100'
                      }`}
                    >
                      {course}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {departments.length > 0 && (
            <div>
              <span className="text-[11px] font-semibold text-slate-600 block mb-1">Allowed Departments</span>
              <div className="flex flex-wrap gap-1.5">
                {departments.map((dept) => {
                  const active = currentCriteria.allowedDepartments.includes(dept);
                  return (
                    <button
                      key={dept}
                      type="button"
                      disabled={disabled}
                      onClick={() => toggleItem('allowedDepartments', dept)}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-semibold border transition-colors disabled:opacity-60 ${
                        active
                          ? 'bg-academic-navy text-white border-academic-navy'
                          : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-100'
                      }`}
                    >
                      {dept}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div>
            <span className="text-[11px] font-semibold text-slate-600 block mb-1">Allowed Academic Years</span>
            <div className="flex flex-wrap gap-1.5">
              {years.map((yr) => {
                const numericYear = Number(yr);
                const active = currentCriteria.allowedYears.map(Number).includes(numericYear);
                return (
                  <button
                    key={yr}
                    type="button"
                    disabled={disabled}
                    onClick={() => toggleItem('allowedYears', numericYear)}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-semibold border transition-colors disabled:opacity-60 ${
                      active
                        ? 'bg-academic-navy text-white border-academic-navy'
                        : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-100'
                    }`}
                  >
                    Year {yr}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
