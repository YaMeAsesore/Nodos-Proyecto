import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClientModule } from '@angular/common/http';
import { ClientesService } from './clientes.service';
import { Cliente } from './cliente.model';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [CommonModule, FormsModule, HttpClientModule],
  templateUrl: './app.component.html',
  styleUrls: ['./app.component.css']
})
export class AppComponent implements OnInit {
  clientes: Cliente[] = [];
  nuevoNombre: string = '';
  error: string = '';
  cargando: boolean = false;
  agregando: boolean = false;

  constructor(private clientesService: ClientesService) {}

  ngOnInit(): void { this.cargarClientes(); }

  cargarClientes(): void {
    this.cargando = true;
    this.error = '';
    this.clientesService.getClientes().subscribe({
      next: (data: Cliente[]) => { this.clientes = data; this.cargando = false; },
      error: (err: any) => { this.error = 'Error al cargar: ' + err.message; this.cargando = false; }
    });
  }

  agregarCliente(): void {
    if (!this.nuevoNombre.trim()) { this.error = 'El nombre no puede estar vacío'; return; }
    this.agregando = true;
    this.clientesService.agregarCliente(this.nuevoNombre.trim()).subscribe({
      next: (cliente: Cliente) => { this.clientes.push(cliente); this.nuevoNombre = ''; this.agregando = false; },
      error: (err: any) => { this.error = 'Error al agregar: ' + (err.error?.error || err.message); this.agregando = false; }
    });
  }

  eliminarCliente(id: number): void {
    this.clientesService.eliminarCliente(id).subscribe({
      next: () => { this.clientes = this.clientes.filter((c: Cliente) => c.id !== id); },
      error: (err: any) => { this.error = 'Error al eliminar: ' + (err.error?.error || err.message); }
    });
  }
}
