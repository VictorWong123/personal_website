import React from 'react';
import ProjectItem from './ProjectItem';

const AllProjectsGrid = ({ projects, onSelect, onCollapse }) => (
    <section className="content-section" aria-labelledby="all-projects-heading">
        <div className="flex items-baseline justify-between">
            <h2 id="all-projects-heading">all projects</h2>
            <button type="button" className="text-button view-all-button" onClick={onCollapse}>
                collapse
            </button>
        </div>
        <div className="project-grid">
            {projects.map(project => (
                <ProjectItem
                    key={project.title}
                    project={project}
                    variant="grid"
                    onSelect={onSelect}
                />
            ))}
        </div>
    </section>
);

export default AllProjectsGrid;
